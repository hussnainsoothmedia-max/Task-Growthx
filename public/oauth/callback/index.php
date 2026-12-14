<?php
/**
 * Step 2 of the admin login: GitHub sends the browser back here with a code.
 * Swap the code for an access token and hand it to the admin window.
 */
require __DIR__ . '/../_config.php';

$cfg = decap_settings();
if (!$cfg) {
    decap_finish('error', ['message' => 'Admin login is not set up yet: decap-oauth.php is missing on the server.']);
}

$code = $_GET['code'] ?? '';
$state = $_GET['state'] ?? '';
$expected = $_COOKIE['decap_oauth_state'] ?? '';
setcookie('decap_oauth_state', '', ['expires' => time() - 3600, 'path' => '/oauth/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);

if ($code === '' || $state === '' || $expected === '' || !hash_equals($expected, $state)) {
    decap_finish('error', ['message' => 'Login check failed. Please close this window and try again.']);
}

$ch = curl_init('https://github.com/login/oauth/access_token');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => ['Accept: application/json'],
    CURLOPT_POSTFIELDS => http_build_query([
        'client_id' => $cfg['client_id'],
        'client_secret' => $cfg['client_secret'],
        'code' => $code,
        'redirect_uri' => decap_redirect_uri(),
    ]),
]);
$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$data = is_string($response) ? json_decode($response, true) : null;
if ($httpCode !== 200 || !is_array($data) || empty($data['access_token'])) {
    $reason = is_array($data) && !empty($data['error_description']) ? $data['error_description'] : 'GitHub did not return a token.';
    decap_finish('error', ['message' => $reason]);
}

decap_finish('success', ['token' => $data['access_token'], 'provider' => 'github']);
