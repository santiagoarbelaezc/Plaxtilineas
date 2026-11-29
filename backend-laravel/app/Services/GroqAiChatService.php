<?php

declare(strict_types=1);

namespace App\Services;

use App\Contracts\AiChatClientInterface;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class GroqAiChatService implements AiChatClientInterface
{
    /**
     * @param  list<array{role: string, content: string}>  $mensajes
     * @param  list<array<string, mixed>>  $productosContexto
     */
    public function generarRespuesta(array $mensajes, array $productosContexto, string $systemPrompt): string
    {
        $apiKey = (string) config('services.groq.api_key', '');
        if ($apiKey === '') {
            throw new RuntimeException('GROQ_API_KEY no configurada');
        }

        $promptConProductos = str_replace(
            '{{PRODUCTOS_JSON}}',
            json_encode($productosContexto, JSON_UNESCAPED_UNICODE) ?: '[]',
            $systemPrompt
        );

        $primaryModel = (string) config('services.groq.model', 'openai/gpt-oss-120b');
        $fallbackModel = trim((string) config('services.groq.fallback_model', 'llama-3.3-70b-versatile'));
        $modelsToTry = array_values(array_unique(array_filter([$primaryModel, $fallbackModel])));

        $baseUrl = (string) config('services.groq.base_url', 'https://api.groq.com/openai/v1');
        $lastError = 'Error desconocido en Groq API';

        foreach ($modelsToTry as $index => $model) {
            $payload = [
                'model' => $model,
                'messages' => array_merge(
                    [['role' => 'system', 'content' => $promptConProductos]],
                    $mensajes
                ),
                'max_tokens' => 800,
                'temperature' => 0.6,
            ];

            $response = Http::withToken($apiKey)
                ->timeout(25)
                ->post("{$baseUrl}/chat/completions", $payload);

            if ($response->successful()) {
                /** @var array{choices?: list<array{message?: array{content?: string}}>} $data */
                $data = $response->json();

                return $data['choices'][0]['message']['content'] ?? 'Lo siento, no pude procesar tu mensaje.';
            }

            $status = $response->status();
            $bodyPreview = mb_substr($response->body(), 0, 300, 'UTF-8');
            $lastError = "Error en Groq API ({$model}): {$status} - {$bodyPreview}";

            Log::warning('Error en Groq API', [
                'model' => $model,
                'status' => $status,
                'body' => $bodyPreview,
                'has_fallback' => $index < count($modelsToTry) - 1,
            ]);

            if (! in_array($status, [404, 413, 429, 500, 502, 503, 504], true)) {
                break;
            }
        }

        throw new RuntimeException($lastError);
    }

    /**
     * @param  list<array{role: string, content: string}>  $mensajes
     */
    public function generarRespuestaDashboard(array $mensajes, string $systemPrompt): string
    {
        $apiKey = (string) config('services.groq.dashboard_api_key', '');
        if ($apiKey === '') {
            $apiKey = (string) config('services.groq.api_key', '');
        }

        if ($apiKey === '') {
            throw new RuntimeException('GROQ_API_KEY_DASHBOARD no configurada');
        }

        $groqMessages = array_merge(
            [['role' => 'system', 'content' => $systemPrompt]],
            $mensajes
        );

        $payload = [
            'model' => (string) config('services.groq.model', 'openai/gpt-oss-120b'),
            'messages' => $groqMessages,
            'max_tokens' => 1000,
            'temperature' => 0.5,
        ];

        $baseUrl = (string) config('services.groq.base_url', 'https://api.groq.com/openai/v1');

        $response = Http::withToken($apiKey)
            ->timeout(30)
            ->post("{$baseUrl}/chat/completions", $payload);

        if (! $response->successful()) {
            Log::error('Error en Groq API Dashboard', [
                'status' => $response->status(),
                'body' => $response->body(),
            ]);
            throw new RuntimeException('Error en Groq API Dashboard: '.$response->status().' - '.$response->body());
        }

        /** @var array{choices?: list<array{message?: array{content?: string}}>} $data */
        $data = $response->json();

        return $data['choices'][0]['message']['content'] ?? 'Lo siento, ocurrió un error procesando tu solicitud.';
    }
}
