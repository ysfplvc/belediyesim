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

// Birlestirilmis kutularin UV'sini dunya olcusune cevirir: doku uzun duvarlarda gerilmez (su, sv: 1 metredeki tekrar)
function worldBoxUV(geo, su, sv) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
        if (ay > ax && ay > az) uv.setXY(i, p.getZ(i) * su, p.getX(i) * sv);
        else if (ax > az) uv.setXY(i, p.getZ(i) * su, p.getY(i) * sv);
        else uv.setXY(i, p.getX(i) * su, p.getY(i) * sv);
    }
    uv.needsUpdate = true;
    return geo;
}
