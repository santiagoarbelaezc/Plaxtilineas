<?php

declare(strict_types=1);

namespace App\Services;

class ChatCatalogSearchService
{
    /** @var list<string> */
    private const STOPWORDS = [
        'para', 'como', 'quiero', 'busco', 'necesito', 'tengo', 'algo', 'unos',
        'unas', 'este', 'esta', 'estos', 'estas', 'donde', 'cual', 'cuales',
        'tiene', 'tienen', 'venden', 'recomiendas', 'recomienda', 'colocarle',
        'ponerle', 'hacer', 'usar', 'sirve', 'material', 'producto', 'productos',
        'precio', 'cuanto', 'cuesta', 'hola', 'buenas', 'buenos', 'dias', 'tardes',
    ];

    public function normalize(string $text): string
    {
        $ascii = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text);
        $lower = mb_strtolower($ascii !== false ? $ascii : $text, 'UTF-8');
        $clean = preg_replace('/[^a-z0-9\s]/', ' ', $lower) ?? $lower;

        return trim(preg_replace('/\s+/', ' ', $clean) ?? $clean);
    }

    public function matchesTerm(string $normalizedHaystack, string $rawNeedle): bool
    {
        $needle = $this->normalize($rawNeedle);
        if ($needle === '' || $normalizedHaystack === '') {
            return false;
        }

        if (str_contains($needle, ' ')) {
            return (bool) preg_match('/(?:^|\s)'.preg_quote($needle, '/').'(?:\s|$)/u', $normalizedHaystack);
        }

        // Límite de palabra al inicio para admitir plurales/derivados (ej. espuma -> espumas)
        // sin falsos positivos en medio de otra palabra (ej. cola en chocolatina).
        return (bool) preg_match('/\b'.preg_quote($needle, '/').'/u', $normalizedHaystack);
    }

    public function detectIntent(string $mensaje): ?string
    {
        $texto = $this->normalize($mensaje);
        /** @var array<string, list<string>> $intenciones */
        $intenciones = config('chat.catalog_terms', []);

        if ($intenciones === []) {
            return null;
        }

        // Regla semántica compuesta: consultas de tapicería/forros para sillas de carro/moto
        $mencionaVehiculo = (bool) preg_match('/\b(carro|auto|vehiculo|camioneta|moto)\b/u', $texto);
        $mencionaAsiento = (bool) preg_match('/\b(silla|sillas|asiento|asientos|cojin|cojines|forro|forros|tapiz|tapizar)\b/u', $texto);
        if ($mencionaVehiculo && $mencionaAsiento && array_key_exists('tapiceria', $intenciones)) {
            return 'tapiceria';
        }

        $intencion = null;
        $mejorPuntaje = 0;

        foreach ($intenciones as $nombre => $terminos) {
            foreach ($terminos as $termino) {
                if (! $this->matchesTerm($texto, $termino)) {
                    continue;
                }

                $palabras = preg_split('/\s+/', trim($this->normalize($termino))) ?: [];
                $puntaje = max(1, count($palabras) * 5);

                if ($nombre === 'pegante' && in_array($termino, [
                    'zapato', 'zapatos', 'pegamento', 'pegante', 'pegar', 'pegarlo', 'pegarla', 'despego', 'despegó', 'pegar cuero', 'pegar caucho',
                ], true)) {
                    $puntaje += 10;
                }

                if ($puntaje > $mejorPuntaje) {
                    $intencion = $nombre;
                    $mejorPuntaje = $puntaje;
                }
            }
        }

        return $intencion;
    }

    /**
     * Busca productos que realmente pertenezcan a la familia solicitada.
     * Exige coincidencia en categoría, subcategoría o nombre (puntaje >= 8).
     *
     * @param  list<array<string, mixed>>  $catalogo
     * @return list<array{id: int, nombre: string, precio: float, imagen: string|null, url: string}>
     */
    public function searchByIntent(string $intencion, array $catalogo, int $limit = 4): array
    {
        /** @var array<string, list<string>> $matchersMap */
        $matchersMap = config('chat.catalog_matchers', []);
        $matchers = $matchersMap[$intencion] ?? [$intencion];

        $coincidencias = [];

        foreach ($catalogo as $producto) {
            $puntaje = $this->scoreProductAgainstTerms($producto, $matchers);
            if ($puntaje >= 8) {
                $coincidencias[] = [
                    'producto' => $producto,
                    'puntaje' => $puntaje,
                ];
            }
        }

        usort($coincidencias, static fn (array $a, array $b): int => $b['puntaje'] <=> $a['puntaje']);

        $top = array_slice(
            array_map(static fn (array $item): array => $item['producto'], $coincidencias),
            0,
            $limit
        );

        return array_map(fn (array $p): array => $this->formatCard($p), $top);
    }

    /**
     * Búsqueda por texto libre como respaldo si la IA falla.
     *
     * @param  list<array<string, mixed>>  $catalogo
     * @return list<array{id: int, nombre: string, precio: float, imagen: string|null, url: string}>
     */
    public function searchByFreeText(string $mensaje, array $catalogo, int $limit = 4): array
    {
        $tokens = $this->extractKeywords($mensaje);
        if ($tokens === []) {
            return [];
        }

        $coincidencias = [];
        foreach ($catalogo as $producto) {
            $puntaje = $this->scoreProductAgainstTerms($producto, $tokens);
            if ($puntaje >= 8) {
                $coincidencias[] = [
                    'producto' => $producto,
                    'puntaje' => $puntaje,
                ];
            }
        }

        usort($coincidencias, static fn (array $a, array $b): int => $b['puntaje'] <=> $a['puntaje']);

        $top = array_slice(
            array_map(static fn (array $item): array => $item['producto'], $coincidencias),
            0,
            $limit
        );

        return array_map(fn (array $p): array => $this->formatCard($p), $top);
    }

    /**
     * Selecciona un subconjunto compacto y relevante del catálogo para enviar a Groq,
     * evitando superar el límite de tokens por minuto (TPM / 413 Payload Too Large).
     *
     * @param  list<array<string, mixed>>  $catalogo
     * @return list<array<string, mixed>>
     */
    public function selectCompactContextForAi(string $mensaje, array $catalogo, int $limit = 25): array
    {
        if ($catalogo === []) {
            return [];
        }

        $tokens = $this->extractKeywords($mensaje);
        $intencion = $this->detectIntent($mensaje);
        /** @var array<string, list<string>> $matchersMap */
        $matchersMap = config('chat.catalog_matchers', []);
        $intentMatchers = $intencion !== null ? ($matchersMap[$intencion] ?? [$intencion]) : [];
        $terms = array_values(array_unique(array_merge($intentMatchers, $tokens)));

        $scored = [];
        foreach ($catalogo as $idx => $producto) {
            $score = $terms !== [] ? $this->scoreProductAgainstTerms($producto, $terms) : 0;
            $scored[] = [
                'producto' => $producto,
                'score' => $score,
                'idx' => $idx,
            ];
        }

        usort($scored, static function (array $a, array $b): int {
            if ($b['score'] !== $a['score']) {
                return $b['score'] <=> $a['score'];
            }

            return $a['idx'] <=> $b['idx'];
        });

        $relevantes = array_values(array_filter($scored, static fn (array $row): bool => $row['score'] > 0));
        $seleccion = $relevantes !== []
            ? array_slice($relevantes, 0, $limit)
            : array_slice($scored, 0, $limit);

        return array_map(function (array $row): array {
            $producto = $row['producto'];
            $desc = trim(strip_tags((string) ($producto['description'] ?? '')));
            if (mb_strlen($desc, 'UTF-8') > 120) {
                $desc = mb_substr($desc, 0, 117, 'UTF-8').'...';
            }

            return [
                'id' => (int) ($producto['id'] ?? 0),
                'nombre' => (string) ($producto['name'] ?? ''),
                'categoria' => (string) ($producto['category_name'] ?? $producto['category'] ?? ''),
                'subcategoria' => (string) ($producto['subcategory_name'] ?? ''),
                'material' => (string) ($producto['material'] ?? ''),
                'precio_desde' => $this->precioMinimo($producto),
                'descripcion' => $desc,
            ];
        }, $seleccion);
    }

    /**
     * @param  array<string, mixed>  $producto
     * @return array{id: int, nombre: string, precio: float, imagen: string|null, url: string}
     */
    public function formatCard(array $producto): array
    {
        $images = is_array($producto['images'] ?? null) ? $producto['images'] : [];
        $firstImage = is_array($images[0] ?? null) ? $images[0] : [];
        $imagen = ! empty($firstImage['url']) ? (string) $firstImage['url'] : null;

        return [
            'id' => (int) ($producto['id'] ?? 0),
            'nombre' => (string) ($producto['name'] ?? ''),
            'precio' => $this->precioMinimo($producto),
            'imagen' => $imagen,
            'url' => '/producto/'.(int) ($producto['id'] ?? 0),
        ];
    }

    /**
     * @param  array<string, mixed>  $producto
     * @param  list<string>  $terms
     */
    private function scoreProductAgainstTerms(array $producto, array $terms): int
    {
        $categoria = $this->normalize(
            (string) ($producto['category_name'] ?? $producto['category'] ?? '')
            .' '
            .(string) ($producto['subcategory_name'] ?? '')
        );
        $nombre = $this->normalize((string) ($producto['name'] ?? ''));
        $material = $this->normalize((string) ($producto['material'] ?? ''));

        $score = 0;
        foreach ($terms as $term) {
            if ($this->matchesTerm($categoria, $term)) {
                $score += 12;
            }
            if ($this->matchesTerm($nombre, $term)) {
                $score += 8;
            }
            if ($this->matchesTerm($material, $term)) {
                $score += 3;
            }
        }

        return $score;
    }

    /**
     * @return list<string>
     */
    private function extractKeywords(string $mensaje): array
    {
        $normalized = $this->normalize($mensaje);
        $parts = preg_split('/\s+/', $normalized) ?: [];
        $keywords = [];

        foreach ($parts as $word) {
            if (mb_strlen($word, 'UTF-8') < 4) {
                continue;
            }
            if (in_array($word, self::STOPWORDS, true)) {
                continue;
            }
            $keywords[] = $word;
        }

        return array_values(array_unique($keywords));
    }

    /**
     * @param  array<string, mixed>  $producto
     */
    private function precioMinimo(array $producto): float
    {
        $variantes = is_array($producto['variants'] ?? null) ? $producto['variants'] : [];
        $precios = array_filter(array_map(
            static fn (mixed $variante): float => is_array($variante) ? (float) ($variante['price'] ?? 0) : 0.0,
            $variantes
        ), static fn (float $precio): bool => $precio > 0);

        if ($precios !== []) {
            return min($precios);
        }

        $basePrice = (float) ($producto['price'] ?? 0);

        return $basePrice > 0 ? $basePrice : 0.0;
    }
}
