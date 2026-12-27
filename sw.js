const CACHE_NAME = 'belediyesim-v1.10.2';
const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.webmanifest',
    './css/styles.css',
    './assets/icon-192.png',
    './assets/icon-512.png',
    './assets/apple-touch-icon.png',
    './js/utils.js',
    './js/audio.js',
    './js/radio.js',
    './js/textures.js',
    './js/state.js',
    './js/snow-field.js',
    './js/sky.js',
    './js/stream.js',
    './js/train.js',
    './js/traffic.js',
    './js/living-city.js',
    './js/city-districts.js',
    './js/fuel-station.js',
    './js/city-life-extras.js',
    './js/bin-bays.js',
    './js/world.js',
    './js/trash-load.js',
    './js/truck.js',
    './js/roof-beacons.js',
    './js/blender-vehicles.js',
    './js/snow-plow.js',
    './js/extra-vehicles.js',
    './js/crew.js',
    './js/road-crew.js',
    './js/fire-truck.js',
    './js/tow-truck.js',
    './js/garage.js',
    './js/cockpit.js',
    './js/workers.js',
    './js/physics.js',
    './js/gameplay.js',
    './js/camera-ui.js',
    './js/controls.js',
    './js/gamepad.js',
    './js/main.js'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    const isSameOrigin = url.origin === self.location.origin;
    const isBinaryAsset = /\.(glb|gltf|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname);

    if (isSameOrigin && isBinaryAsset) {
        // Cache-first for heavy 3D models & images (fast repeat mobile loads)
        event.respondWith(
            caches.match(req).then(cached => cached || fetch(req).then(res => {
                if (res && res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then(c => c.put(req, copy));
                }
                return res;
            }))
        );
        return;
    }

    // Network-first (bypassing browser HTTP cache) for HTML/JS/CSS & manifest so mobile updates arrive immediately
    event.respondWith(
        fetch(req, { cache: 'no-store' }).then(res => {
            if (res && res.ok && isSameOrigin) {
                const copy = res.clone();
                caches.open(CACHE_NAME).then(c => c.put(req, copy));
            }
            return res;
        }).catch(() => caches.match(req, { ignoreSearch: true }))
    );
});
