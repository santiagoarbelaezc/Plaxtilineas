<?php

declare(strict_types=1);

return [
    /*
    |--------------------------------------------------------------------------
    | Canonical catalog search terms (user intent triggers)
    |--------------------------------------------------------------------------
    |
    | Palabras y frases que el usuario suele escribir para expresar su necesidad.
    | Se separan de `catalog_matchers` para que los sinónimos de consulta no
    | contaminen el filtrado de tarjetas del catálogo.
    */
    'catalog_terms' => [
        'tapiceria' => [
            'tapiceria', 'tapicería', 'tapizar', 'cuerina', 'cuerinas',
            'cuero', 'cuero sintetico', 'cuero sintético', 'cojineria', 'cojinería',
            'sillas de carro', 'sillas del carro', 'sillas para carro',
            'asientos de carro', 'asientos del carro', 'asiento de carro',
            'forro para carro', 'forros para carro', 'forrar sillas',
            'material para mi carro', 'colocarle a las sillas',
        ],
        'espuma' => [
            'espuma', 'espumas', 'espumado', 'relleno', 'acolchado', 'colchoneta',
        ],
        'lamina_espuma' => [
            'lamina espuma', 'lámina espuma', 'espuma para mueble',
            'espuma para sofa', 'espuma para sofá', 'espuma para sillon',
        ],
        'plastico' => [
            'plastico', 'plástico', 'plasticos', 'plásticos',
            'polietileno', 'polipropileno', 'plastificar',
        ],
        'empaque' => [
            'empaque', 'empaques', 'embalaje', 'embalajes',
            'empacar', 'envolver', 'proteger mercancía', 'proteger mercancia',
        ],
        'malla' => [
            'malla', 'mallas', 'gallinero', 'gallinas', 'gallina',
            'aves', 'corral', 'encerrar', 'encerrarlas',
        ],
        'polisombra' => [
            'polisombra', 'sombra', 'cubrir cultivo', 'invernadero', 'proteger del sol',
        ],
        'colchon' => ['colchon', 'colchón', 'colchones', 'descanso', 'cama'],
        'tela' => [
            'tela', 'telas', 'tapiz', 'cerramiento', 'fique', 'mantel',
        ],
        'lona' => [
            'lona', 'lonas', 'impermeable', 'carpa', 'cubierta', 'techo provisional',
        ],
        'cinta' => [
            'cinta', 'cintas', 'cinta adhesiva', 'enmascarar', 'embalar con cinta',
        ],
        'soga' => [
            'soga', 'sogas', 'cuerda', 'cuerdas', 'amarrar',
            'ganadera', 'marinera', 'pisadora',
        ],
        'cabuya' => ['cabuya', 'cabuya ecologica', 'cabuya ecológica', 'yute'],
        'amarra' => ['amarra', 'amarras', 'brida', 'bridas', 'sujetar cables'],
        'alambre' => ['alambre', 'alambres', 'alambrar', 'cerca de alambre'],
        'piso' => [
            'piso', 'pisos', 'tapete para carro', 'alfajor', 'estoperol', 'piso pvc',
        ],
        'tapete' => ['tapete', 'tapetes', 'alfombra', 'piso para carro'],
        'vinilo' => ['vinilo', 'vinilos', 'vinilo transparente'],
        'geotextil' => [
            'geotextil', 'drenaje de suelo', 'filtrar suelo',
            'separar tierra', 'controlar erosion', 'controlar erosión',
        ],
        'neopreno' => ['neopreno', 'traje', 'proteccion termica', 'protección térmica'],
        'grama' => ['grama', 'grama sintetica', 'grama sintética', 'pasto sintetico', 'pasto sintético'],
        'carton' => ['carton', 'cartón', 'corrugado', 'caja', 'cajas'],
        'clavo' => ['clavo', 'clavos', 'puntilla', 'puntillas', 'fijar madera'],
        'ductolon' => ['ductolon', 'ductolón', 'aislamiento de tuberia', 'aislamiento de tubería'],
        'strech' => ['strech', 'stretch', 'film', 'envolver pallet', 'envolver palet'],
        'thermolon' => ['thermolon', 'thermolón', 'aislamiento termico', 'aislamiento térmico'],
        'yumbolon' => ['yumbolon', 'yumbolón', 'espuma polietileno', 'proteccion de piso', 'protección de piso'],
        'pegante' => [
            'pegante', 'pegantes', 'pegamento', 'pegamentos', 'pegar',
            'pegarlo', 'pegarla', 'despego', 'despegó',
            'adhesivo', 'adhesiva', 'silicona',
            'pegar cuero', 'pegar caucho', 'zapato', 'zapatos',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Strict catalog matchers per family (matched against product category/name)
    |--------------------------------------------------------------------------
    |
    | Solo se muestran tarjetas cuyos campos principales (categoría, subcategoría
    | o nombre) coincidan con alguno de estos términos canónicos de la familia.
    */
    'catalog_matchers' => [
        'tapiceria' => ['cuerina', 'tapiceria', 'vinilo', 'pranna', 'cuero', 'tela', 'espuma'],
        'espuma' => ['espuma', 'espumado', 'colchoneta', 'yumbolon'],
        'lamina_espuma' => ['espuma', 'lamina', 'espumado'],
        'plastico' => ['plastico', 'polietileno', 'polipropileno', 'vinilo'],
        'empaque' => ['empaque', 'embalaje', 'strech', 'stretch', 'burbuja', 'bolsa', 'carton', 'caja'],
        'malla' => ['malla', 'gallinero', 'zaranda', 'mosquitero'],
        'polisombra' => ['polisombra', 'sombra'],
        'colchon' => ['colchon', 'colchoneta'],
        'tela' => ['tela', 'fique', 'mantel', 'cuerina', 'tapiceria'],
        'lona' => ['lona', 'carpa', 'impermeable'],
        'cinta' => ['cinta'],
        'soga' => ['soga', 'cuerda', 'manila', 'piola'],
        'cabuya' => ['cabuya', 'yute'],
        'amarra' => ['amarra', 'brida'],
        'alambre' => ['alambre'],
        'piso' => ['piso', 'alfajor', 'estoperol', 'tapete'],
        'tapete' => ['tapete', 'alfombra', 'piso'],
        'vinilo' => ['vinilo'],
        'geotextil' => ['geotextil'],
        'neopreno' => ['neopreno'],
        'grama' => ['grama', 'pasto'],
        'carton' => ['carton', 'corrugado', 'caja'],
        'clavo' => ['clavo', 'puntilla'],
        'ductolon' => ['ductolon'],
        'strech' => ['strech', 'stretch', 'film'],
        'thermolon' => ['thermolon'],
        'yumbolon' => ['yumbolon'],
        'pegante' => ['pegante', 'pegamento', 'adhesivo', 'silicona', 'pl285', 'afix', 'boxer'],
    ],

    'labels' => [
        'tapiceria' => 'tapicería y cuerina automotriz',
        'lamina_espuma' => 'lámina de espuma',
        'plastico' => 'plástico',
        'colchon' => 'colchón',
        'cabuya' => 'cabuya',
        'amarra' => 'amarras plásticas',
        'alambre' => 'alambre',
        'piso' => 'piso',
        'geotextil' => 'geotextil',
        'ductolon' => 'ductolón',
        'strech' => 'stretch',
        'thermolon' => 'thermolón',
        'yumbolon' => 'yumbolón',
    ],

    'search_keys' => [
        'tapiceria' => 'cuerina',
        'lamina_espuma' => 'espuma',
        'plastico' => 'plastico',
        'colchon' => 'colchon',
        'amarra' => 'amarra',
        'geotextil' => 'geotextil',
        'ductolon' => 'ductolon',
        'strech' => 'strech',
        'thermolon' => 'thermolon',
        'yumbolon' => 'yumbolon',
    ],
];
