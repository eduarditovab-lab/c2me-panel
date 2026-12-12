<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
  http_response_code(204);
  exit;
}

function salir(int $status, array $payload): void {
  http_response_code($status);
  echo json_encode($payload, JSON_UNESCAPED_UNICODE);
  exit;
}

function colorDe(string $nuevo, string $previo = ''): string {
  $nuevo = trim($nuevo);
  if (preg_match('/^(quitar|ninguno|none|transparente)$/i', $nuevo)) return '';
  if (preg_match('/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/', $nuevo)) return strtolower($nuevo);
  $nombres = [
    'azul' => '#1d4e89',
    'marino' => '#122a44',
    'blanco' => '#ffffff',
    'negro' => '#16181d',
    'rojo' => '#aa151b',
    'verde' => '#0f8f5b',
    'dorado' => '#c4a46a',
    'gris' => '#eef1f6',
    'rosa' => '#f4d7e3',
  ];
  $clave = mb_strtolower($nuevo);
  if (isset($nombres[$clave])) return $nombres[$clave];
  return preg_match('/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/', $previo) ? strtolower($previo) : '';
}

function textoOpcional(string $nuevo, string $previo, int $max): string {
  $nuevo = trim($nuevo);
  if (preg_match('/^(quitar|ninguno|none)$/i', $nuevo)) return '';
  $limpio = limpiar($nuevo, $max);
  if ($limpio !== '') return $limpio;
  return limpiar($previo, $max);
}

function banderaDe($nuevo, $previo): bool {
  if (is_bool($nuevo)) return $nuevo;
  $texto = mb_strtolower(trim((string) $nuevo));
  if (in_array($texto, ['1', 'si', 'sí', 'true', 'yes'], true)) return true;
  if (in_array($texto, ['0', 'no', 'quitar', 'false'], true)) return false;
  return (bool) $previo;
}

function extrasDe(array $datos, ?array $actual): array {
  $base = is_array($actual) && is_array($actual['extras'] ?? null) ? $actual['extras'] : [];
  $nuevo = is_array($datos['extras'] ?? null) ? $datos['extras'] : [];
  $texto = function (string $clave, int $max) use ($nuevo, $base): string {
    if (!array_key_exists($clave, $nuevo)) return limpiar((string) ($base[$clave] ?? ''), $max);
    return textoOpcional((string) $nuevo[$clave], (string) ($base[$clave] ?? ''), $max);
  };
  $bandera = function (string $clave) use ($nuevo, $base): bool {
    if (!array_key_exists($clave, $nuevo)) return (bool) ($base[$clave] ?? false);
    return banderaDe($nuevo[$clave], $base[$clave] ?? false);
  };
  $enum = function (string $clave, array $opciones, string $defecto) use ($nuevo, $base): string {
    $previo = (string) ($base[$clave] ?? '');
    if (!array_key_exists($clave, $nuevo)) return in_array($previo, $opciones, true) ? $previo : $defecto;
    $valor = mb_strtolower(trim((string) $nuevo[$clave]));
    if (in_array($valor, $opciones, true)) return $valor;
    return in_array($previo, $opciones, true) ? $previo : $defecto;
  };
  $frases = function (string $clave, int $max, int $largo) use ($nuevo, $base): array {
    if (!array_key_exists($clave, $nuevo)) {
      return array_values(array_filter(array_map(fn ($item) => limpiar((string) $item, $largo), (array) ($base[$clave] ?? []))));
    }
    if (is_string($nuevo[$clave]) && preg_match('/^(quitar|ninguno|none)$/i', trim($nuevo[$clave]))) return [];
    $salida = [];
    foreach (array_slice(is_array($nuevo[$clave]) ? $nuevo[$clave] : [], 0, $max) as $item) {
      $limpio = limpiar((string) $item, $largo);
      if ($limpio !== '') $salida[] = $limpio;
    }
    return $salida;
  };
  $filas = function (string $clave, array $campos, int $max) use ($nuevo, $base): array {
    if (!array_key_exists($clave, $nuevo)) return is_array($base[$clave] ?? null) ? array_slice($base[$clave], 0, $max) : [];
    if (is_string($nuevo[$clave]) && preg_match('/^(quitar|ninguno|none)$/i', trim($nuevo[$clave]))) return [];
    $salida = [];
    foreach (array_slice(is_array($nuevo[$clave]) ? $nuevo[$clave] : [], 0, $max) as $item) {
      if (!is_array($item)) continue;
      $fila = [];
      $tiene = false;
      foreach ($campos as $campo => $largo) {
        if ($campo === 'estrellas') {
          $fila['estrellas'] = max(1, min(5, (int) ($item['estrellas'] ?? 5)));
          continue;
        }
        if ($campo === 'destacado') {
          $fila['destacado'] = banderaDe($item['destacado'] ?? false, false);
          continue;
        }
        $fila[$campo] = limpiar((string) ($item[$campo] ?? ''), $largo);
        if ($fila[$campo] !== '') $tiene = true;
      }
      if ($tiene) $salida[] = $fila;
    }
    return $salida;
  };
  $degradado = (string) ($base['degradado'] ?? '');
  if (array_key_exists('degradado', $nuevo)) {
    $pedido = trim((string) $nuevo['degradado']);
    if (preg_match('/^(quitar|ninguno|none)$/i', $pedido)) $degradado = '';
    elseif (preg_match('/^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6})$/', $pedido, $colores)) {
      $degradado = strtolower($colores[1] . ',' . $colores[2]);
    }
  }
  $video = (string) ($base['video'] ?? '');
  if (array_key_exists('video', $nuevo)) {
    $pedido = trim((string) $nuevo['video']);
    if (preg_match('/^(quitar|ninguno|none)$/i', $pedido)) $video = '';
    elseif (preg_match('/youtu\.be|youtube\.com|vimeo\.com/i', $pedido)) $video = mb_substr($pedido, 0, 200);
  }
  $countdown = (string) ($base['countdown'] ?? '');
  if (array_key_exists('countdown', $nuevo)) {
    $pedido = trim((string) $nuevo['countdown']);
    if (preg_match('/^(quitar|ninguno|none)$/i', $pedido)) $countdown = '';
    elseif (preg_match('/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/', $pedido)) $countdown = $pedido;
  }
  $medicion = (string) ($base['medicion'] ?? '');
  if (array_key_exists('medicion', $nuevo)) {
    $pedido = trim((string) $nuevo['medicion']);
    if (preg_match('/^(quitar|ninguno|none)$/i', $pedido)) $medicion = '';
    elseif (preg_match('/^G-[A-Z0-9]{4,}$/', $pedido)) $medicion = $pedido;
  }
  $sobrePrevio = is_array($base['sobre'] ?? null) ? $base['sobre'] : [];
  if (!array_key_exists('sobre', $nuevo)) {
    $sobre = [
      'titulo' => limpiar((string) ($sobrePrevio['titulo'] ?? ''), 72),
      'texto' => limpiar((string) ($sobrePrevio['texto'] ?? ''), 320),
    ];
  } elseif (is_string($nuevo['sobre']) && preg_match('/^(quitar|ninguno|none)$/i', trim($nuevo['sobre']))) {
    $sobre = ['titulo' => '', 'texto' => ''];
  } else {
    $sobreNuevo = is_array($nuevo['sobre']) ? $nuevo['sobre'] : [];
    $sobre = [
      'titulo' => textoOpcional((string) ($sobreNuevo['titulo'] ?? ''), (string) ($sobrePrevio['titulo'] ?? ''), 72),
      'texto' => textoOpcional((string) ($sobreNuevo['texto'] ?? ''), (string) ($sobrePrevio['texto'] ?? ''), 320),
    ];
  }
  return [
    'hero' => $enum('hero', ['portada', 'columnas', 'completo', 'imagen', 'video', 'ancho'], ''),
    'soloLogo' => $bandera('soloLogo'),
    'degradado' => $degradado,
    'video' => $video,
    'overlay' => $bandera('overlay'),
    'countdown' => $countdown,
    'badges' => $frases('badges', 4, 32),
    'impacto' => $bandera('impacto'),
    'navFija' => $bandera('navFija'),
    'zigzag' => $bandera('zigzag'),
    'testimonios' => $filas('testimonios', ['nombre' => 40, 'texto' => 180, 'estrellas' => 1], 4),
    'logos' => $frases('logos', 8, 28),
    'faq' => $filas('faq', ['pregunta' => 90, 'respuesta' => 220], 6),
    'precios' => $filas('precios', ['nombre' => 28, 'precio' => 24, 'detalle' => 80, 'destacado' => 1], 3),
    'galeria' => $bandera('galeria'),
    'estadisticas' => $filas('estadisticas', ['numero' => 16, 'etiqueta' => 32], 4),
    'sobre' => $sobre,
    'franja' => $texto('franja', 90),
    'formulario' => $enum('formulario', ['contacto', 'mensaje', 'newsletter', 'descarga', 'pasos'], 'contacto'),
    'validacion' => $bandera('validacion'),
    'privacidad' => $bandera('privacidad'),
    'pais' => $bandera('pais'),
    'ctaRepetido' => $bandera('ctaRepetido'),
    'footerColumnas' => $bandera('footerColumnas'),
    'mapa' => $texto('mapa', 120),
    'legales' => $bandera('legales'),
    'newsletter' => $bandera('newsletter'),
    'copyright' => $texto('copyright', 80),
    'redes' => $texto('redes', 120),
    'whatsappFlotante' => $bandera('whatsappFlotante'),
    'volverArriba' => $bandera('volverArriba'),
    'cookies' => $bandera('cookies'),
    'oferta' => $texto('oferta', 90),
    'fuente' => $enum('fuente', ['moderna', 'clasica', 'impacto'], 'moderna'),
    'animacion' => $bandera('animacion'),
    'minimalista' => $bandera('minimalista'),
    'ilustracion' => $bandera('ilustracion'),
    'oscuroToggle' => $bandera('oscuroToggle'),
    'medicion' => $medicion,
  ];
}

function seccionesDe($valor): array {
  $validas = [
    'datos' => 'datos', 'intro' => 'intro', 'introduccion' => 'intro', 'catalogo' => 'catalogo', 'productos' => 'catalogo',
    'paraquien' => 'paraQuien', 'beneficios' => 'beneficios', 'pasos' => 'pasos', 'estadisticas' => 'estadisticas',
    'sobre' => 'sobre', 'nosotros' => 'sobre', 'galeria' => 'galeria', 'testimonios' => 'testimonios', 'precios' => 'precios',
    'faq' => 'faq', 'preguntas' => 'faq', 'prueba' => 'prueba', 'franja' => 'franja', 'logos' => 'logos',
  ];
  $salida = [];
  foreach (is_array($valor) ? $valor : [] as $item) {
    if (!is_string($item)) continue;
    $clave = strtolower(preg_replace('/[^a-z]/i', '', strtr($item, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'Á' => 'a', 'É' => 'e', 'Í' => 'i', 'Ó' => 'o', 'Ú' => 'u'])) ?? '');
    if (isset($validas[$clave]) && !in_array($validas[$clave], $salida, true)) $salida[] = $validas[$clave];
  }
  return $salida;
}

function acentoVivo(string $hex): bool {
  $limpio = ltrim($hex, '#');
  if (!preg_match('/^([\da-f]{3}|[\da-f]{6})$/i', $limpio)) return false;
  if (strlen($limpio) === 3) $limpio = $limpio[0] . $limpio[0] . $limpio[1] . $limpio[1] . $limpio[2] . $limpio[2];
  $r = hexdec(substr($limpio, 0, 2)) / 255;
  $g = hexdec(substr($limpio, 2, 2)) / 255;
  $b = hexdec(substr($limpio, 4, 2)) / 255;
  $max = max($r, $g, $b);
  $min = min($r, $g, $b);
  $luz = ($max + $min) / 2;
  $saturacion = $max == $min ? 0 : ($max - $min) / (1 - abs(2 * $luz - 1));
  return $saturacion >= 0.28 && $luz >= 0.18 && $luz <= 0.62;
}

function limpiar(string $value, int $max): string {
  $text = trim(preg_replace('/\s+/u', ' ', strip_tags($value)) ?? '');
  return mb_substr($text, 0, $max);
}

$openai = require __DIR__ . '/clave.php';
if (!is_string($openai) || $openai === '') {
  salir(500, ['error' => 'Falta la llave de la IA.']);
}

$raw = file_get_contents('php://input') ?: '';
$body = json_decode($raw, true);
if (!is_array($body)) {
  salir(400, ['error' => 'No entendí el pedido.']);
}

$accionPublica = (string) ($body['accion'] ?? '') === 'visita';
$auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
$token = '';
if (preg_match('/Bearer\s+(\S+)/i', $auth, $match)) {
  $token = $match[1];
} elseif (is_string($body['token'] ?? null)) {
  $token = $body['token'];
}
if ($token === '' && !$accionPublica) {
  salir(401, ['error' => 'Tu sesión venció. Entra otra vez.']);
}

$supabase = 'https://gwfqsawsuydbrszdpgah.supabase.co';
$anon = 'sb_publishable_Sa_4BEeRDq_5q2fwAH8GKw_fNNaCOXs';
$verificar = curl_init($supabase . '/auth/v1/user');
curl_setopt_array($verificar, [
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_TIMEOUT => 20,
  CURLOPT_HTTPHEADER => [
    'apikey: ' . $anon,
    'Authorization: Bearer ' . $token,
  ],
]);
curl_setopt($verificar, CURLOPT_RETURNTRANSFER, true);
$usuarioRaw = $accionPublica ? '' : curl_exec($verificar);
$sesion = $accionPublica ? 200 : (int) curl_getinfo($verificar, CURLINFO_HTTP_CODE);
curl_close($verificar);
$usuario = json_decode(is_string($usuarioRaw) ? $usuarioRaw : '', true);
$userId = is_array($usuario) ? (string) ($usuario['id'] ?? '') : '';
if (!$accionPublica && ($sesion !== 200 || $userId === '')) {
  salir(401, ['error' => 'Tu sesión venció. Entra otra vez.']);
}

function usoDe($datos): array {
  $uso = is_array($datos['usage'] ?? null) ? $datos['usage'] : [];
  $entrada = (int) ($uso['prompt_tokens'] ?? $uso['input_tokens'] ?? 0);
  $salida = (int) ($uso['completion_tokens'] ?? $uso['output_tokens'] ?? 0);
  $total = (int) ($uso['total_tokens'] ?? 0);
  if ($total === 0) $total = $entrada + $salida;
  return ['entrada' => $entrada, 'salida' => $salida, 'total' => $total];
}

function sumarUso(array $base, array $extra): array {
  return [
    'entrada' => ($base['entrada'] ?? 0) + ($extra['entrada'] ?? 0),
    'salida' => ($base['salida'] ?? 0) + ($extra['salida'] ?? 0),
    'total' => ($base['total'] ?? 0) + ($extra['total'] ?? 0),
  ];
}

function pedirTexto(string $key, string $system, array $messages, int $max, float $temperatura = 0.4, bool $json = false): array {
  $chat = array_merge([['role' => 'system', 'content' => $system]], $messages);
  $cuerpo = [
    'model' => 'gpt-4o-mini',
    'temperature' => $temperatura,
    'max_tokens' => $max,
    'messages' => $chat,
  ];
  if ($json) $cuerpo['response_format'] = ['type' => 'json_object'];
  $peticion = curl_init('https://api.openai.com/v1/chat/completions');
  curl_setopt_array($peticion, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 50,
    CURLOPT_HTTPHEADER => [
      'Content-Type: application/json',
      'Authorization: Bearer ' . $key,
    ],
    CURLOPT_POSTFIELDS => json_encode($cuerpo, JSON_UNESCAPED_UNICODE),
  ]);
  $respuesta = curl_exec($peticion);
  $codigo = (int) curl_getinfo($peticion, CURLINFO_HTTP_CODE);
  curl_close($peticion);
  $datos = json_decode(is_string($respuesta) ? $respuesta : '', true);
  $texto = trim((string) ($datos['choices'][0]['message']['content'] ?? ''));
  if ($codigo !== 200 || $texto === '') {
    salir(502, ['error' => 'La IA no respondió. Intenta otra vez en un momento.']);
  }
  return ['texto' => $texto, 'tokens' => usoDe(is_array($datos) ? $datos : [])];
}

function leerJson(string $text): array {
  $trimmed = trim($text);
  $trimmed = preg_replace('/^```json\s*/i', '', $trimmed) ?? $trimmed;
  $trimmed = preg_replace('/^```\s*/', '', $trimmed) ?? $trimmed;
  $trimmed = preg_replace('/```$/', '', $trimmed) ?? $trimmed;
  $start = strpos($trimmed, '{');
  $end = strrpos($trimmed, '}');
  if ($start === false || $end === false || $end <= $start) {
    salir(502, ['error' => 'La IA no respondió. Intenta otra vez en un momento.']);
  }
  $datos = json_decode(substr($trimmed, $start, $end - $start + 1), true);
  return is_array($datos) ? $datos : [];
}

function generarFotos(string $openai, string $supabase, string $token, string $anon, string $userId, array $prompts, array &$tokens, string $estilo = 'foto'): array {
  $prompts = array_values(array_filter($prompts, fn ($item) => trim((string) $item) !== ''));
  if ($userId === '' || !$prompts) return [];
  $multi = curl_multi_init();
  $handles = [];
  foreach ($prompts as $indice => $prompt) {
    $peticion = curl_init('https://api.openai.com/v1/images/generations');
    curl_setopt_array($peticion, [
      CURLOPT_POST => true,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 90,
      CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'Authorization: Bearer ' . $openai,
      ],
      CURLOPT_POSTFIELDS => json_encode([
        'model' => 'gpt-image-2',
        'prompt' => ($estilo === 'ilustracion'
          ? 'Ilustración plana y limpia, sin texto, sin letras y sin logos. '
          : 'Fotografía profesional y realista para el sitio web de un negocio real, luz natural suave, nitidez alta, sin texto, sin letras, sin logos, sin marcas de agua y sin aspecto de foto de stock. ') . $prompt,
        'size' => '1536x1024',
        'quality' => 'medium',
        'n' => 1,
      ], JSON_UNESCAPED_UNICODE),
    ]);
    curl_multi_add_handle($multi, $peticion);
    $handles[] = $peticion;
  }
  $activo = null;
  do {
    curl_multi_exec($multi, $activo);
    if ($activo) curl_multi_select($multi);
  } while ($activo);

  $fotos = [];
  foreach ($handles as $indice => $peticion) {
    $raw = curl_multi_getcontent($peticion);
    $datos = json_decode(is_string($raw) ? $raw : '', true);
    if (is_array($datos)) $tokens = sumarUso($tokens, usoDe($datos));
    $codigo = base64_decode((string) ($datos['data'][0]['b64_json'] ?? ''), true);
    $origenUrl = (string) ($datos['data'][0]['url'] ?? '');
    curl_multi_remove_handle($multi, $peticion);
    curl_close($peticion);
    if ((!is_string($codigo) || $codigo === '') && $origenUrl !== '') {
      $bajar = curl_init($origenUrl);
      curl_setopt_array($bajar, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30, CURLOPT_FOLLOWLOCATION => true]);
      $bajado = curl_exec($bajar);
      curl_close($bajar);
      $codigo = is_string($bajado) ? $bajado : '';
    }
    if (!is_string($codigo) || $codigo === '') continue;
    $ruta = rawurlencode($userId) . '/' . time() . '-' . $indice . '-pagina.png';
    $subida = curl_init($supabase . '/storage/v1/object/medios/' . $ruta);
    curl_setopt_array($subida, [
      CURLOPT_POST => true,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => 30,
      CURLOPT_HTTPHEADER => [
        'Authorization: Bearer ' . $token,
        'apikey: ' . $anon,
        'Content-Type: image/png',
        'x-upsert: false',
      ],
      CURLOPT_POSTFIELDS => $codigo,
    ]);
    curl_exec($subida);
    $estado = (int) curl_getinfo($subida, CURLINFO_HTTP_CODE);
    curl_close($subida);
    if ($estado >= 200 && $estado < 300) {
      $fotos[] = [
        'url' => $supabase . '/storage/v1/object/public/medios/' . $ruta,
        'nombre' => $indice === 0 ? 'Portada' : 'Foto ' . $indice,
        'origen' => 'ia',
      ];
    }
  }
  curl_multi_close($multi);
  return $fotos;
}

function mesFotos(): string {
  $zona = new DateTimeZone('America/Costa_Rica');
  return (new DateTime('now', $zona))->format('Y-m');
}

function reglasFotosPlan(string $nombre, bool $admin): array {
  return ['max' => null, 'base' => 3, 'galeria' => 5];
}

function notaCupoFotos($max, int $usadas, $numero, bool $sinNumero): string {
  if ($max === null) return '';
  $quedan = max(0, $max - $usadas);
  if ($quedan === 0) {
    return "Te quedaste sin imágenes de la IA en esta landing este mes. El máximo es {$max}. Ya estás usando {$usadas}. Continúa con imágenes tuyas: súbelas al chat.";
  }
  if ($numero !== null && $numero > $max) {
    return "Solo tienes {$max} imágenes de la IA por landing al mes. Ya estás usando {$usadas}. Puedes usar más imágenes que tú subas al chat.";
  }
  if ($sinNumero || ($numero !== null && $numero > $quedan)) {
    return "El máximo es {$max} imágenes de la IA por landing al mes. Ya estás usando {$usadas}. Te quedan {$quedan}. Puedes subir las tuyas al chat.";
  }
  return '';
}

$accion = (string) ($body['accion'] ?? 'chat');

$completar = function (string $system, array $chat, int $max) use ($openai): string {
  $mensajes = [['role' => 'system', 'content' => $system]];
  foreach ($chat as $item) $mensajes[] = $item;
  $pedido = curl_init('https://api.openai.com/v1/chat/completions');
  curl_setopt_array($pedido, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 40,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $openai],
    CURLOPT_POSTFIELDS => json_encode([
      'model' => 'gpt-4o-mini',
      'temperature' => 0.3,
      'max_tokens' => $max,
      'messages' => $mensajes,
    ]),
  ]);
  $crudo = curl_exec($pedido);
  curl_close($pedido);
  $datos = json_decode(is_string($crudo) ? $crudo : '', true);
  return trim((string) ($datos['choices'][0]['message']['content'] ?? ''));
};

$conversacion = function (int $tope, int $largo) use ($body): array {
  $chat = [];
  foreach (array_slice(is_array($body['messages'] ?? null) ? $body['messages'] : [], -$tope) as $item) {
    if (!is_array($item)) continue;
    $rol = (string) ($item['role'] ?? '');
    $texto = limpiar((string) ($item['text'] ?? ''), $largo);
    if (($rol === 'user' || $rol === 'model') && $texto !== '') {
      $chat[] = ['role' => $rol === 'model' ? 'assistant' : 'user', 'content' => $texto];
    }
  }
  while ($chat && $chat[0]['role'] !== 'user') array_shift($chat);
  return $chat;
};

if ($accion === 'visita') {
  $slug = strtolower(trim((string) ($body['slug'] ?? '')));
  if (!preg_match('/^[a-z0-9-]{1,80}$/', $slug)) salir(400, ['error' => 'No encontré esa página.']);
  $chat = $conversacion(8, 500);
  if (!$chat) salir(400, ['error' => 'Escribe una pregunta.']);
  $rpc = curl_init($supabase . '/rest/v1/rpc/pagina_publica');
  curl_setopt_array($rpc, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'apikey: ' . $anon, 'Authorization: Bearer ' . $anon],
    CURLOPT_POSTFIELDS => json_encode(['p_slug' => $slug]),
  ]);
  $pagina = json_decode((string) curl_exec($rpc), true);
  curl_close($rpc);
  $landing = is_array($pagina['campaign']['landing'] ?? null) ? $pagina['campaign']['landing'] : [];
  $marca = limpiar((string) ($landing['marca'] ?? $pagina['campaign']['nombre'] ?? 'esta página'), 80);
  $ficha = limpiar((string) ($landing['titulo'] ?? '') . "\n" . (string) ($landing['subtitulo'] ?? '') . "\n" . (string) ($landing['introduccion'] ?? '') . "\n" . (string) ($landing['cierre'] ?? ''), 4000);
  if (!is_array($pagina['campaign'] ?? null) || $ficha === '') salir(404, ['error' => 'Esta página no tiene un chat.']);
  $texto = $completar("Atiendes en la página «{$marca}». Hablas en español, claro y breve, como quien vende ese producto. Respondes solo con esta información: qué ofrecen, precios, lugar, horario y cómo escribir. Si el dato no está, dilo en una frase y ofrece el formulario o el WhatsApp. No inventes precios ni disponibilidad. No hables del panel.\n{$ficha}", $chat, 500);
  if ($texto === '') salir(502, ['error' => 'No pude responder. Intenta otra vez.']);
  salir(200, ['text' => $texto]);
}

if ($accion === 'chat') {
  $messages = is_array($body['messages'] ?? null) ? array_slice($body['messages'], -12) : [];
  $chat = [];
  foreach ($messages as $item) {
    if (!is_array($item)) continue;
    $rol = (string) ($item['role'] ?? '');
    $texto = trim((string) ($item['text'] ?? ''));
    if ($texto === '' || ($rol !== 'user' && $rol !== 'model')) continue;
    $chat[] = [
      'role' => $rol === 'model' ? 'assistant' : 'user',
      'content' => mb_substr($texto, 0, 1500),
    ];
  }
  while ($chat && $chat[0]['role'] !== 'user') {
    array_shift($chat);
  }
  if (!$chat) {
    salir(400, ['error' => 'Escribe una pregunta.']);
  }
  $context = mb_substr((string) ($body['context'] ?? ''), 0, 8000);
  $system = implode("\n", array_filter([
    'Eres el asistente de c2-me.app, un panel para campañas, contactos y ventas.',
    'Respondes en español, en frases cortas y concretas.',
    'No inventes cifras. Si un dato no viene en el contexto, di que no lo tienes.',
    'Si preguntan la fecha de un contacto, usa la fecha de la lista. Es el día en que dejó sus datos. No digas que te falta si está escrita.',
    'Una cuenta Demo o Pro solo tiene sus contactos. No hables de contactos de otra cuenta.',
    'No menciones el modelo ni hables de llaves o de servidores.',
    'Puedes explicar Campañas, Contactos, Clientes Potenciales, Informes, Marketing y Educación.',
    $context !== '' ? "Datos actuales del panel:\n{$context}" : '',
  ]));
  $respuesta = pedirTexto($openai, $system, $chat, 800);
  salir(200, ['text' => $respuesta['texto']]);
}

if ($accion === 'landing') {
  $pedido = limpiar((string) ($body['pedido'] ?? ''), 12000);
  $actual = is_array($body['actual'] ?? null) ? $body['actual'] : null;
  $baseMedios = $supabase . '/storage/v1/object/public/medios/';
  $medios = [];
  foreach (array_slice(is_array($body['medios'] ?? null) ? $body['medios'] : [], -20) as $item) {
    if (is_array($item) && is_string($item['url'] ?? null) && strpos($item['url'], $baseMedios) === 0 && strlen($item['url']) < 400) {
      $medios[] = ['url' => $item['url'], 'nombre' => limpiar((string) ($item['nombre'] ?? ''), 80) ?: 'Foto'];
    }
  }
  $previasUrls = [];
  foreach (is_array($actual['imagenes'] ?? null) ? $actual['imagenes'] : [] as $item) {
    if (is_array($item) && is_string($item['url'] ?? null)) $previasUrls[] = $item['url'];
  }
  $catalogoPrevio = is_array($actual['catalogo'] ?? null) ? array_values(array_filter($actual['catalogo'], 'is_array')) : [];
  $permitidas = array_merge(array_column($medios, 'url'), $previasUrls, [(string) ($actual['logo'] ?? '')], array_map(fn ($item) => (string) ($item['imagen'] ?? ''), $catalogoPrevio));
  $permitidas = array_values(array_filter($permitidas, fn ($url) => $url !== ''));
  if (mb_strlen($pedido) < ($actual ? 2 : 8)) {
    salir(400, ['error' => $actual ? 'Dime qué quieres cambiar.' : 'Escribe un poco más. Con «vendo motos» alcanza para armar la página.']);
  }
  $persona = limpiar((string) ($body['persona'] ?? ''), 80);
  $plan = is_array($body['plan'] ?? null) ? $body['plan'] : [];
  $nombrePlan = limpiar((string) ($plan['nombre'] ?? 'Demo'), 40);
  $cupoPlan = (int) ($plan['landings'] ?? 0);
  $piso = "Plan {$nombrePlan}. El mínimo es una página completa: introducción, 3 datos, 4 beneficios, 3 pasos, para quién es, cierre y botón.";
  $cantidadFotos = 1;
  if (preg_match('/premium|equipo/i', $nombrePlan)) {
    $piso = 'Plan Premium. El mínimo es introducción, 4 datos, 6 beneficios, 4 o 5 pasos, para quién es, 4 preguntas en faq, cierre y botón. Si hay historia o forma de trabajar, va en sobre.';
    $cantidadFotos = 3;
  } elseif (preg_match('/\bpro\b/i', $nombrePlan)) {
    $piso = 'Plan Pro. El mínimo es introducción, 4 datos, 5 beneficios, 4 pasos, para quién es, 3 preguntas en faq, cierre y botón.';
    $cantidadFotos = 2;
  } elseif (preg_match('/basic/i', $nombrePlan)) $piso = 'Plan Basic. El mínimo es introducción, 3 datos, 4 o 5 beneficios, 3 o 4 pasos, para quién es, cierre y botón.';
  elseif (preg_match('/demo/i', $nombrePlan)) $piso = 'Plan Demo. El mínimo es una landing completa: introducción, 3 datos, 4 beneficios, 3 pasos, para quién es, cierre y botón.';
  if ($cupoPlan > 0) $piso .= " Esta cuenta puede tener hasta {$cupoPlan} landings y esta página ocupa una.";
  $voz = ' Escribe como una persona del oficio, con datos concretos. Varía el largo de las frases. Prohibido: lleva tu negocio al siguiente nivel, descubre el secreto, solución integral, experiencia única, potencia tu, transforma tu, calidad y estilo, Contáctanos ahora, Más información, Ventajas de elegirnos, Ideal para quienes buscan calidad. Sin emojis ni exclamaciones. El titulo no es una categoría genérica: dice qué hace este negocio y qué lo distingue, con un dato del pedido (lugar, plazo, material, método o cliente). tituloBeneficios, tituloPasos, tituloParaQuien y tituloCierre salen del oficio, no de plantilla. El cta es una acción concreta como Pedir cotización o Reservar mi cita. El largo depende de lo que te contaron: con poca información cumple el mínimo del plan; con mucha, usa todo (hasta 6 beneficios, 5 pasos, 6 preguntas, 4 datos y sobre). No resumas ni dejes fuera servicios, precios, zonas, horarios, materiales, garantías, formas de pago o entrega que te hayan dado.';
  $forma = ' ' . $piso . $voz . ' Devuelve solo JSON con marca (nombre del negocio tal como lo dieron o el nombre de la campaña, nunca inventado), acento (color de marca en hex que encaje con el oficio y se lea con texto blanco, nada de grises), datos (3 o 4 objetos con etiqueta y valor: hechos cortos como zona, horario, entrega o modalidad, sin cifras inventadas), faq (preguntas reales de clientes con pregunta y respuesta, sin inventar), sobre (titulo y texto si el pedido trae historia, si no vacío), fotos (3 descripciones de fotos reales: portada en plano general, detalle del trabajo y resultado terminado), kicker, titulo, subtitulo, introduccion, tituloBeneficios, tituloPasos, tituloParaQuien, tituloCierre, beneficios (de 4 a 6 objetos con titulo y texto de dos frases), pasos (de 3 a 5 objetos), paraQuien, catalogo (productos, modelos, platos, planes o servicios concretos del pedido, hasta 9, cada uno con nombre, detalle de una frase, caracteristicas de 2 a 4 frases cortas, precio tal como lo dieron o vacío, e imagen con la url exacta de una foto subida o vacío; si piden catálogo sin decir los productos usa productos típicos del negocio sin marcas ni precios inventados; si no aplica, lista vacía), tituloCatalogo, ctaCatalogo (botón de cada producto, como Comprar, Reservar o Pedir; nunca Ver detalles, porque abre WhatsApp para pedirlo), logo (url exacta de una foto subida, o quitar), imagenes (urls exactas de fotos subidas, la primera es la portada; solo si piden usarlas), orden (lista completa con el orden de las secciones: datos, intro, catalogo, paraQuien, beneficios, pasos, estadisticas, sobre, galeria, testimonios, precios, faq, prueba, franja, logos; la portada va arriba y el contacto abajo siempre; si piden una sección después de la portada, arriba o primero, va en el primer lugar; ejemplo: pon el catálogo después de la portada da orden ["catalogo","datos","intro","paraQuien","beneficios","pasos","faq"]), ocultar (claves de secciones que no se muestran, lista vacía para mostrar todas), cierre, prueba, cta, fondo, footer, banner y extras. fondo es un color hex como #122a44, quitar para volver al claro, o vacío si no cambia. footer es una frase, quitar para sacarlo, o vacío si no cambia. banner es true solo si piden la imagen ancha arriba. extras solo lleva las claves del cambio pedido. Claves: hero (portada, columnas, ancho, video), soloLogo (true muestra el logo sin el nombre), degradado (#112233,#445566 o quitar), video (YouTube o Vimeo, o quitar), overlay, countdown (YYYY-MM-DDTHH:MM o quitar), badges (lista o quitar), impacto, navFija, zigzag, testimonios [{nombre,texto,estrellas}], logos (nombres o quitar), faq [{pregunta,respuesta}], precios [{nombre,precio,detalle,destacado}], galeria, estadisticas [{numero,etiqueta}], sobre {titulo,texto} o quitar, franja (texto o quitar), formulario (contacto, mensaje, newsletter, descarga, pasos), validacion, privacidad, pais, ctaRepetido, footerColumnas, mapa (dirección o quitar), legales, newsletter, copyright, redes, whatsappFlotante, volverArriba, cookies, oferta (texto o quitar), fuente (moderna, clasica, impacto), animacion, minimalista, ilustracion, oscuroToggle, medicion (ID G- o quitar). No inventes testimonios, precios, estadísticas, fechas, direcciones ni IDs. El chat en vivo es whatsappFlotante. No escribas HTML.';
  $system = $actual
    ? 'Actualizas una landing que ya existe. Aplica todo lo que pide el mensaje, aunque sean varios cambios a la vez (textos, colores, fondo, orden, secciones, fotos o logo), y conserva el resto. Para mover secciones devuelve orden completo; para esconderlas usa ocultar. El diseño pedido va en extras. Si no hay precio, fecha o garantía, no los inventes. No uses emojis.' . $forma
    : 'Armas el texto de una landing en español para un negocio real. Usa solo lo que te contaron. Si piden un diseño concreto, ponlo en extras. Si no hay precio, fecha o garantía, no los inventes. No uses frases vacías ni emojis.' . $forma;
  $listaMedios = '';
  if ($medios) {
    $lineas = [];
    foreach ($medios as $indice => $item) {
      $lineas[] = "- «{$item['nombre']}»" . ($indice === count($medios) - 1 ? ' (la última que subió)' : '') . ": {$item['url']}";
    }
    $listaMedios = "\nFotos subidas por la persona (usa la url exacta si las pones en logo, imagenes o en un producto):\n" . implode("\n", $lineas);
  }
  $contenido = $actual
    ? "Landing actual:\n" . json_encode($actual, JSON_UNESCAPED_UNICODE) . $listaMedios . "\nCambio pedido:\n{$pedido}"
    : "Persona: " . ($persona !== '' ? $persona : 'el negocio') . $listaMedios . "\nQué vende:\n{$pedido}";
  $respuesta = pedirTexto($openai, $system, [[
    'role' => 'user',
    'content' => $contenido,
  ]], 7000, 0.6, true);
  $tokens = $respuesta['tokens'];
  $datos = leerJson($respuesta['texto']);
  $extrasCrudos = is_array($datos['extras'] ?? null) ? $datos['extras'] : [];
  foreach (['hero', 'degradado', 'video', 'countdown', 'badges', 'impacto', 'zigzag', 'soloLogo', 'testimonios', 'logos', 'precios', 'galeria', 'estadisticas', 'franja', 'formulario', 'validacion', 'privacidad', 'pais', 'ctaRepetido', 'mapa', 'legales', 'newsletter', 'copyright', 'redes', 'whatsappFlotante', 'volverArriba', 'cookies', 'oferta', 'fuente', 'minimalista', 'oscuroToggle', 'medicion'] as $claveExtra) {
    $valorExtra = $datos[$claveExtra] ?? null;
    if ($valorExtra !== null && $valorExtra !== '' && $valorExtra !== [] && !array_key_exists($claveExtra, $extrasCrudos)) $extrasCrudos[$claveExtra] = $valorExtra;
  }
  if (!array_key_exists('faq', $extrasCrudos) && is_array($datos['faq'] ?? null) && $datos['faq']) {
    $extrasCrudos['faq'] = $datos['faq'];
  }
  if (!array_key_exists('sobre', $extrasCrudos) && is_array($datos['sobre'] ?? null) && trim((string) ($datos['sobre']['titulo'] ?? '')) !== '') {
    $extrasCrudos['sobre'] = $datos['sobre'];
  }
  $datos['extras'] = $extrasCrudos;
  $hechos = [];
  foreach (array_slice(is_array($datos['datos'] ?? null) ? $datos['datos'] : [], 0, 4) as $item) {
    if (!is_array($item)) continue;
    $etiqueta = limpiar((string) ($item['etiqueta'] ?? ''), 24);
    $valor = limpiar((string) ($item['valor'] ?? ''), 44);
    if ($etiqueta !== '' && $valor !== '') $hechos[] = ['etiqueta' => $etiqueta, 'valor' => $valor];
  }
  if (!$hechos && is_array($actual['datos'] ?? null)) $hechos = array_slice($actual['datos'], 0, 4);
  $previas = is_array($actual['imagenes'] ?? null) ? array_values(array_filter($actual['imagenes'], fn ($item) => is_array($item) && !empty($item['url']))) : [];
  $puntos = function ($value) {
    $lista = is_array($value) ? array_slice($value, 0, 6) : [];
    $salida = [];
    foreach ($lista as $item) {
      $titulo = limpiar(is_array($item) ? (string) ($item['titulo'] ?? '') : (string) $item, 72);
      $texto = is_array($item) ? limpiar((string) ($item['texto'] ?? ''), 280) : '';
      if ($titulo !== '') $salida[] = ['titulo' => $titulo, 'texto' => $texto];
    }
    return $salida;
  };
  $conservar = function (array $nueva, string $clave) use ($actual, $pedido): array {
    $previa = is_array($actual) && isset($actual[$clave]) && is_array($actual[$clave]) ? $actual[$clave] : [];
    if (preg_match('/quita|eliminar|elimina|borra|saca/iu', $pedido)) return $nueva;
    if (!$previa || count($nueva) >= count($previa)) return $nueva;
    return $previa;
  };
  $extras = extrasDe($datos, $actual);
  $logo = trim(is_string($datos['logo'] ?? null) ? $datos['logo'] : '');
  if (preg_match('/^(quitar|ninguno|none)$/i', $logo)) $logo = '';
  elseif (!in_array($logo, $permitidas, true)) $logo = in_array((string) ($actual['logo'] ?? ''), $permitidas, true) ? (string) $actual['logo'] : '';
  if (!$actual && $logo === '') {
    foreach ($medios as $item) {
      if (preg_match('/logo/i', $item['nombre'])) {
        $logo = $item['url'];
        break;
      }
    }
  }
  $catalogo = [];
  if (!(is_string($datos['catalogo'] ?? null) && preg_match('/^(quitar|ninguno|none)$/i', trim($datos['catalogo'])))) {
    foreach (array_slice(is_array($datos['catalogo'] ?? null) ? $datos['catalogo'] : [], 0, 9) as $item) {
      if (!is_array($item)) continue;
      $nombreProducto = limpiar(is_string($item['nombre'] ?? null) ? $item['nombre'] : '', 60);
      if ($nombreProducto === '') continue;
      $igual = [];
      foreach ($catalogoPrevio as $viejo) {
        if (($viejo['nombre'] ?? '') === $nombreProducto) {
          $igual = $viejo;
          break;
        }
      }
      $rasgos = [];
      foreach (array_slice(is_array($item['caracteristicas'] ?? null) ? $item['caracteristicas'] : [], 0, 4) as $rasgo) {
        $limpio = limpiar(is_string($rasgo) ? $rasgo : '', 70);
        if ($limpio !== '') $rasgos[] = $limpio;
      }
      $imagen = trim(is_string($item['imagen'] ?? null) ? $item['imagen'] : '');
      $catalogo[] = [
        'nombre' => $nombreProducto,
        'detalle' => limpiar(is_string($item['detalle'] ?? null) ? $item['detalle'] : '', 180),
        'caracteristicas' => $rasgos,
        'precio' => limpiar(is_scalar($item['precio'] ?? null) ? (string) $item['precio'] : '', 28),
        'imagen' => in_array($imagen, $permitidas, true) ? $imagen : (string) ($igual['imagen'] ?? ''),
      ];
    }
    if (!$catalogo) $catalogo = $catalogoPrevio;
  }
  $elegidas = [];
  foreach (is_array($datos['imagenes'] ?? null) ? $datos['imagenes'] : [] as $item) {
    $url = trim(is_array($item) ? (string) ($item['url'] ?? '') : (is_string($item) ? $item : ''));
    if ($url !== '' && $url !== $logo && in_array($url, $permitidas, true) && !in_array($url, array_column($elegidas, 'url'), true)) {
      $elegidas[] = ['url' => $url, 'nombre' => 'Foto', 'origen' => 'subida'];
    }
  }
  $elegidas = array_slice($elegidas, 0, 16);
  $marcaFinal = textoOpcional(is_string($datos['marca'] ?? null) ? $datos['marca'] : '', (string) ($actual['marca'] ?? ''), 40);
  $acentoNuevo = colorDe(is_string($datos['acento'] ?? null) ? $datos['acento'] : '', '');
  $acentoPrevio = colorDe((string) ($actual['acento'] ?? ''), '');
  $acentos = ['#1d4ed8', '#0f766e', '#b45309', '#be185d', '#7c3aed', '#15803d', '#c2410c', '#0369a1'];
  if ($acentoNuevo !== '' && (preg_match('/\bcolor(es)?\b|acento|\btonos?\b|negro|gris|plateado|dorado/iu', $pedido) || acentoVivo($acentoNuevo))) $acentoFinal = $acentoNuevo;
  elseif ($acentoPrevio !== '') $acentoFinal = $acentoPrevio;
  else $acentoFinal = $acentos[abs(crc32($marcaFinal !== '' ? $marcaFinal : $pedido)) % count($acentos)];
  if ($logo !== '' && preg_match('/solo (el )?logo|sin (el )?nombre/iu', $pedido)) $extras['soloLogo'] = true;
  elseif (preg_match('/(con|muestra|mostrar|pon) (el )?nombre/iu', $pedido)) $extras['soloLogo'] = false;
  $orden = seccionesDe($datos['orden'] ?? null);
  if (!$orden) $orden = seccionesDe($actual['orden'] ?? null);
  $ocultar = array_key_exists('ocultar', $datos) ? seccionesDe($datos['ocultar']) : seccionesDe($actual['ocultar'] ?? null);
  $planoPedido = strtr(mb_strtolower($pedido), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ñ' => 'n']);
  $hablaFotos = preg_match('/\b(foto|fotos|imagen|imagenes|galeria|portada|banner)\b/', $planoPedido) === 1;
  $numeroFotos = null;
  if ($hablaFotos && preg_match('/\b(\d{1,2})\s*(foto|imagen)/', $planoPedido, $coincidencia)) $numeroFotos = (int) $coincidencia[1];
  elseif ($hablaFotos && preg_match('/\b(foto|imagen\w*|galeria)\b\D{0,20}(\d{1,2})\b/', $planoPedido, $coincidencia)) $numeroFotos = (int) $coincidencia[2];
  elseif ($hablaFotos && preg_match('/\b(\d{1,2})\b/', $planoPedido, $coincidencia)) $numeroFotos = (int) $coincidencia[1];
  $pideGaleria = $hablaFotos && preg_match('/\bgaleria\b/', $planoPedido) === 1;
  $pideReemplazo = $hablaFotos && preg_match('/\b(cambia|cambiar|reemplaza|no sirven|no sirve|nuevas|otra vez|de nuevo|regenera)\b/', $planoPedido) === 1;
  $perfilCurl = curl_init($supabase . '/rest/v1/perfiles?id=eq.' . rawurlencode($userId) . '&select=rol,membresia');
  curl_setopt_array($perfilCurl, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => ['apikey: ' . $anon, 'Authorization: Bearer ' . $token],
  ]);
  $perfil = json_decode((string) curl_exec($perfilCurl), true);
  curl_close($perfilCurl);
  $filaPerfil = is_array($perfil) && isset($perfil[0]) && is_array($perfil[0]) ? $perfil[0] : [];
  $esAdmin = in_array((string) ($filaPerfil['rol'] ?? ''), ['admin', 'soporte'], true);
  $reglas = reglasFotosPlan((string) ($filaPerfil['membresia'] ?? $nombrePlan), $esAdmin);
  $mes = mesFotos();
  $guardado = is_array($actual) && is_array($actual['fotosIa'] ?? null) ? $actual['fotosIa'] : null;
  if ($guardado && ($guardado['mes'] ?? '') === $mes) $usadas = max(0, (int) ($guardado['usadas'] ?? 0));
  elseif ($guardado && !empty($guardado['mes'])) $usadas = 0;
  else {
    $usadas = 0;
    foreach ($previas as $previa) {
      if (($previa['origen'] ?? '') === 'ia') $usadas++;
    }
  }
  $imagenNota = '';
  $fotos = [];
  if ($elegidas) $fotos = $elegidas;
  if (!$fotos && is_array($body['fotos'] ?? null)) {
    foreach (array_slice($body['fotos'], 0, 16) as $foto) {
      if (is_array($foto) && is_string($foto['url'] ?? null) && $foto['url'] !== '' && !in_array($foto['url'], array_column($previas, 'url'), true)) {
        $fotos[] = $foto;
      }
    }
  }
  if (!$fotos && !$actual) {
    foreach ($medios as $item) {
      if ($item['url'] !== $logo && count($fotos) < 16) $fotos[] = ['url' => $item['url'], 'nombre' => $item['nombre'], 'origen' => 'subida'];
    }
  }
  $propias = $fotos;
  $cabe = $reglas['max'] === null ? 10 : max(0, $reglas['max'] - $usadas);
  $cantidad = $pideGaleria ? $reglas['galeria'] : $reglas['base'];
  $generar = false;
  $aviso = '';
  if (!$elegidas && !$propias && !$actual) {
    if ($numeroFotos !== null && $reglas['max'] !== null && ($numeroFotos > $reglas['max'] || $numeroFotos > $cabe)) {
      $aviso = notaCupoFotos($reglas['max'], $usadas, $numeroFotos, false);
    } elseif ($numeroFotos !== null) {
      $cantidad = min($numeroFotos, $cabe);
    }
    $cantidad = min($cantidad, $cabe);
    $generar = $cantidad > 0;
  } elseif (!$elegidas && $actual && $hablaFotos) {
    if ($reglas['max'] === null && $numeroFotos === null) {
      $cantidad = $reglas['base'];
      $generar = true;
    } elseif ($reglas['max'] === null && $numeroFotos > 10) {
      $cantidad = 10;
      $generar = true;
      $aviso = 'En este pedido hice 10. Puedes pedir otra tanda.';
    } elseif ($numeroFotos === null || $cabe === 0 || ($reglas['max'] !== null && ($numeroFotos > $reglas['max'] || $numeroFotos > $cabe))) {
      $aviso = notaCupoFotos($reglas['max'], $usadas, $numeroFotos, $numeroFotos === null);
      $fotos = $previas;
    } else {
      $cantidad = $numeroFotos;
      $generar = true;
    }
  } elseif (!$elegidas && $actual && !$previas) {
    $cantidad = min($cantidad, $cabe);
    $generar = $cantidad > 0;
  } elseif (!$elegidas && !$fotos) {
    $fotos = $previas;
  }
  if ($generar) {
    $ideas = [];
    $escenas = is_array($datos['fotos'] ?? null) ? array_values($datos['fotos']) : [];
    for ($indice = 0; $indice < $cantidad; $indice++) {
      $escena = limpiar(is_string($escenas[$indice] ?? null) ? $escenas[$indice] : '', 200);
      $ideas[] = ($escena !== '' ? "Escena: {$escena}. " : '') . "Contexto: {$pedido}";
    }
    $nuevas = generarFotos($openai, $supabase, $token, $anon, $userId, $ideas, $tokens, !empty($extras['ilustracion']) ? 'ilustracion' : 'foto');
    $usadas += count($nuevas);
    if ($pideReemplazo) {
      $baseFotos = array_values(array_filter($previas, fn ($item) => ($item['origen'] ?? '') !== 'ia'));
    } else {
      $baseFotos = $actual ? $previas : [];
    }
    $fotos = array_slice(array_merge($baseFotos, $nuevas, $propias), 0, 16);
    if (!$fotos) $fotos = $previas;
    if ($aviso === '' && $reglas['max'] === null && $numeroFotos !== null && $numeroFotos > 10) {
      $aviso = 'En este pedido hice 10. Puedes pedir otra tanda.';
    }
    if ($aviso === '' && $numeroFotos !== null && $reglas['max'] !== null && $numeroFotos > $reglas['max']) {
      $aviso = notaCupoFotos($reglas['max'], $usadas, $numeroFotos, false);
    }
  }
  $imagenNota = trim($aviso . ($fotos ? '' : ' La página quedó lista. Sube la foto en Multimedia.'));
  if (count($fotos) > 1 && !preg_match('/quita(r)? (la )?galeria/i', $planoPedido)) $extras['galeria'] = true;
  $fotosIa = ['mes' => $mes, 'usadas' => $usadas];
  salir(200, [
    'tokens' => $tokens,
    'landing' => [
    'pedido' => $actual ? limpiar(trim((string) ($actual['pedido'] ?? '') . "\n" . $pedido), 12000) : $pedido,
    'marca' => $marcaFinal,
    'acento' => $acentoFinal,
    'logo' => $logo,
    'orden' => $orden,
    'ocultar' => $ocultar,
    'catalogo' => $catalogo,
    'tituloCatalogo' => textoOpcional(is_string($datos['tituloCatalogo'] ?? null) ? $datos['tituloCatalogo'] : '', (string) ($actual['tituloCatalogo'] ?? ''), 48),
    'ctaCatalogo' => preg_replace('/^(ver detalles?|ver m[aá]s|m[aá]s informaci[oó]n)$/iu', 'Pedir', textoOpcional(is_string($datos['ctaCatalogo'] ?? null) ? $datos['ctaCatalogo'] : '', (string) ($actual['ctaCatalogo'] ?? ''), 20)),
    'datos' => $hechos,
    'kicker' => limpiar((string) ($datos['kicker'] ?? ''), 42) ?: limpiar((string) ($actual['kicker'] ?? ''), 42),
    'titulo' => limpiar((string) ($datos['titulo'] ?? ''), 96) ?: limpiar((string) ($actual['titulo'] ?? ''), 96),
    'subtitulo' => limpiar((string) ($datos['subtitulo'] ?? ''), 360) ?: limpiar((string) ($actual['subtitulo'] ?? ''), 360),
    'introduccion' => textoOpcional((string) ($datos['introduccion'] ?? ''), (string) ($actual['introduccion'] ?? ''), 700),
    'tituloBeneficios' => textoOpcional((string) ($datos['tituloBeneficios'] ?? ''), (string) ($actual['tituloBeneficios'] ?? ''), 48),
    'tituloPasos' => textoOpcional((string) ($datos['tituloPasos'] ?? ''), (string) ($actual['tituloPasos'] ?? ''), 48),
    'tituloParaQuien' => textoOpcional((string) ($datos['tituloParaQuien'] ?? ''), (string) ($actual['tituloParaQuien'] ?? ''), 48),
    'tituloCierre' => textoOpcional((string) ($datos['tituloCierre'] ?? ''), (string) ($actual['tituloCierre'] ?? ''), 48),
    'beneficios' => $conservar($puntos($datos['beneficios'] ?? []), 'beneficios'),
    'pasos' => $conservar($puntos($datos['pasos'] ?? []), 'pasos'),
    'paraQuien' => (function () use ($datos, $actual) {
      $origen = $datos['paraQuien'] ?? null;
      $lista = [];
      foreach (array_slice(is_array($origen) ? $origen : [], 0, 4) as $item) {
        $limpio = limpiar(is_array($item) ? (string) ($item['texto'] ?? $item['titulo'] ?? '') : (string) $item, 110);
        if ($limpio !== '') $lista[] = $limpio;
      }
      if ($lista || !is_array($actual['paraQuien'] ?? null)) return $lista;
      $previa = [];
      foreach (array_slice($actual['paraQuien'], 0, 4) as $item) {
        $limpio = limpiar(is_array($item) ? (string) ($item['texto'] ?? $item['titulo'] ?? '') : (string) $item, 110);
        if ($limpio !== '') $previa[] = $limpio;
      }
      return $previa;
    })(),
    'cierre' => textoOpcional((string) ($datos['cierre'] ?? ''), (string) ($actual['cierre'] ?? ''), 480),
    'prueba' => textoOpcional((string) ($datos['prueba'] ?? ''), (string) ($actual['prueba'] ?? ''), 320),
    'cta' => limpiar((string) ($datos['cta'] ?? ''), 36) ?: (limpiar((string) ($actual['cta'] ?? ''), 36) ?: 'Quiero que me contacten'),
    'fondo' => colorDe((string) ($datos['fondo'] ?? ''), (string) ($actual['fondo'] ?? '')),
    'footer' => textoOpcional((string) ($datos['footer'] ?? ''), (string) ($actual['footer'] ?? ''), 180),
    'banner' => banderaDe($datos['banner'] ?? null, $actual['banner'] ?? false),
    'extras' => $extras,
    'imagenes' => $fotos,
    'imagenNota' => $imagenNota,
    'fotosIa' => $fotosIa,
  ]]);
}

if ($accion === 'flujo') {
  $pedido = limpiar((string) ($body['pedido'] ?? ''), 800);
  if (mb_strlen($pedido) < 8) {
    salir(400, ['error' => 'Describe qué tiene que pasar.']);
  }
  $system = 'Conviertes un pedido en una automatización corta. Devuelve solo JSON con nombre y pasos (de 1 a 4). Cada paso tiene cuando y entonces. El entonces solo puede avisar en el panel, dejar un recordatorio o pasar el contacto a contactado. No prometas enviar WhatsApp, correo ni SMS. Español, sin emojis.';
  $respuesta = pedirTexto($openai, $system, [['role' => 'user', 'content' => $pedido]], 800);
  $datos = leerJson($respuesta['texto']);
  $pasos = [];
  foreach (array_slice(is_array($datos['pasos'] ?? null) ? $datos['pasos'] : [], 0, 4) as $paso) {
    if (!is_array($paso)) continue;
    $cuando = limpiar((string) ($paso['cuando'] ?? ''), 120);
    $entonces = limpiar((string) ($paso['entonces'] ?? ''), 120);
    if ($cuando !== '' && $entonces !== '') $pasos[] = ['cuando' => $cuando, 'entonces' => $entonces];
  }
  $nombre = limpiar((string) ($datos['nombre'] ?? ''), 48);
  if ($nombre === '' || !$pasos) {
    salir(502, ['error' => 'No se pudo armar la regla. Intenta de nuevo.']);
  }
  salir(200, ['flujo' => ['nombre' => $nombre, 'pedido' => $pedido, 'pasos' => $pasos]]);
}

salir(404, ['error' => 'No encontré esa acción.']);
