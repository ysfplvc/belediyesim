/**
 * ============================================================
 * 0. GLOBAL ERROR HANDLER & MATH UTILITIES
 * ============================================================
 */
function showFatalError(msg) {
    const ov = document.getElementById('error-overlay');
    const em = document.getElementById('error-message');
    if (em) em.textContent = msg;
    if (ov) ov.classList.remove('hidden');
}

window.onerror = function (message, source, lineno) {
    showFatalError('Çalışma hatası: ' + message + (lineno ? ' (Satır ' + lineno + ')' : ''));
    return false;
};

function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
}
