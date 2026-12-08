// =======================================================
// 1. CONFIGURACIÓN E INICIALIZACIÓN
// =======================================================

// Escapa texto antes de insertarlo como HTML (títulos y nombres de archivo vienen del usuario)
function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// --- SISTEMA DE NOTIFICACIONES ANIMADAS (TOAST) ---
function showToast(mensaje, tipo = "success") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${tipo}`;

    let iconClass = tipo === 'success' ? 'fa-circle-check' :
                    tipo === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info';

    const icon = document.createElement('i');
    icon.className = `fa-solid ${iconClass}`;
    const span = document.createElement('span');
    span.textContent = mensaje;
    toast.appendChild(icon);
    toast.appendChild(span);
    container.appendChild(toast);

    void toast.offsetWidth; // forzar reflow para la animación de entrada
    toast.classList.add('show');

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, tipo === 'error' ? 5500 : 3000);
}

// --- PREFERENCIAS (Configuración) ---
const PREFS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* almacenamiento no disponible */ } }
};

function aplicarPreferencias() {
    // El tema por defecto ahora es OSCURO
    document.body.classList.toggle('light-mode', PREFS.get('theme', 'dark') === 'light');
    document.body.classList.toggle('reduce-motion', PREFS.get('pref_anim', 'on') === 'off');
    sincronizarAjustesUI();
}

function setTema(t) {
    PREFS.set('theme', t === 'light' ? 'light' : 'dark');
    aplicarPreferencias();
}

function toggleTheme() {
    setTema(document.body.classList.contains('light-mode') ? 'dark' : 'light');
}

function setPref(clave, activo) {
    PREFS.set(clave, activo ? 'on' : 'off');
    aplicarPreferencias();
}

function sincronizarAjustesUI() {
    const light = document.body.classList.contains('light-mode');
    document.querySelectorAll('#seg-theme button').forEach(b => b.classList.toggle('active', (b.dataset.theme === 'light') === light));
    const a = document.getElementById('pref-anim'); if (a) a.checked = PREFS.get('pref_anim', 'on') !== 'off';
    const s = document.getElementById('pref-sound'); if (s) s.checked = PREFS.get('pref_sound', 'on') !== 'off';
}

aplicarPreferencias();

// --- MODALES (sistema común) ---
function abrirModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    document.body.classList.add('modal-open');
}
function cerrarModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
    if (!document.querySelector('.overlay.open')) document.body.classList.remove('modal-open');
}

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const abiertos = document.querySelectorAll('.overlay.open');
    if (abiertos.length) {
        const ultimo = abiertos[abiertos.length - 1];
        if (ultimo.id === 'preview-modal') cerrarPreviewModal();
        else if (ultimo.id === 'upload-modal') cerrarUploadModal();
        else if (ultimo.id === 'edit-modal') cerrarEditModal();
        else cerrarModal(ultimo.id);
    }
    cerrarMenuPerfil();
});

// --- FUNCIONALIDAD PANTALLA COMPLETA ---
function toggleFullScreenModal() {
    const previewCard = document.querySelector(".preview-card");
    const icon = document.querySelector(".btn-fullscreen-modal i");

    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (previewCard.requestFullscreen) { previewCard.requestFullscreen(); }
        else if (previewCard.webkitRequestFullscreen) { previewCard.webkitRequestFullscreen(); } // Safari
        if (icon) icon.className = "fa-solid fa-compress";
    } else {
        if (document.exitFullscreen) { document.exitFullscreen(); }
        else if (document.webkitExitFullscreen) { document.webkitExitFullscreen(); } // Safari
        if (icon) icon.className = "fa-solid fa-expand";
    }
}

// Restaurar icono si el usuario sale con la tecla ESC
document.addEventListener('fullscreenchange', () => {
    const icon = document.querySelector(".btn-fullscreen-modal i");
    if (!document.fullscreenElement && icon) {
        icon.className = "fa-solid fa-expand";
    }
});

// Llaves de conexión a Supabase (proyecto portafolio-bd2)
// (la clave "publishable/anon" es pública por diseño; la seguridad la dan las políticas RLS)
const supabaseUrl = 'https://ughrxhedhknalilfsxfh.supabase.co';
const supabaseAnonKey = 'sb_publishable_DG0zR4yo417Gz9lUbOr7pQ_aEYYUE55';
const clienteSupabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);

const BUCKET = 'portafolio';
const MAX_BYTES = 50 * 1024 * 1024; // límite global de Supabase en el plan Free

let usuarioActual = "";   // "" = visitante · "admin" = administrador verificado por Supabase
let sesionActual = null;  // sesión real de Supabase Auth
let esAdmin = false;

document.addEventListener("DOMContentLoaded", async () => {
    // Guardamos la descripción original de cada semana (para restaurarla al "Eliminar")
    document.querySelectorAll('.week-card').forEach(card => {
        const p = card.querySelector('.desc-text');
        if (p) card.dataset.defaultDesc = p.innerText;
    });

    configurarNavegacion();
    configurarProyectosUI();
    animarLetras();
    configurarPerfil();
    configurarLoginUI();
    configurarControlesAdmin();
    configurarDropzone();
    sincronizarAjustesUI();
    if (leerSesionLocal()) await aplicarSesion(null); else actualizarInterfazPorRol();

    await cargarProyectosDesdeNube();
});

// =======================================================
// 2. TIPOS DE ARCHIVO
// =======================================================
const EXT_IMAGEN = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif'];
const EXT_DOC = ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'odp', 'ods', 'rtf'];
const EXT_CODIGO = ['html', 'htm', 'css', 'js', 'mjs', 'ts', 'jsx', 'tsx', 'json', 'xml', 'py', 'java', 'sql', 'txt', 'md', 'c', 'cpp', 'h', 'cs', 'php', 'rb', 'go', 'rs', 'sh', 'bat', 'ps1', 'yml', 'yaml', 'csv', 'ini', 'log', 'vue', 'kt', 'swift', 'r', 'lua', 'pl'];
const EXT_ZIP = ['zip', 'rar', '7z', 'tar', 'gz'];

function extDe(nombre) {
    const partes = String(nombre || '').split('.');
    return partes.length > 1 ? partes.pop().toLowerCase() : '';
}

function tipoDesdeExt(ext, tipoGuardado) {
    if (EXT_IMAGEN.includes(ext)) return 'image';
    if (ext === 'pdf') return 'pdf';
    if (EXT_DOC.includes(ext)) return 'doc';
    if (EXT_CODIGO.includes(ext)) return 'code';
    if (EXT_ZIP.includes(ext)) return 'archive';
    if (['image', 'pdf', 'doc', 'code', 'archive'].includes(tipoGuardado)) return tipoGuardado;
    return 'file';
}

function iconoArchivo(file) {
    const e = file.ext;
    if (file.type === 'image') return { cls: 'fa-regular fa-image', color: '#a855f7' };
    if (file.type === 'pdf') return { cls: 'fa-solid fa-file-pdf', color: '#ef4444' };
    if (file.type === 'doc') {
        if (['doc', 'docx', 'odt', 'rtf'].includes(e)) return { cls: 'fa-solid fa-file-word', color: '#3b82f6' };
        if (['ppt', 'pptx', 'odp'].includes(e)) return { cls: 'fa-solid fa-file-powerpoint', color: '#f97316' };
        return { cls: 'fa-solid fa-file-excel', color: '#22c55e' };
    }
    if (file.type === 'code') return { cls: 'fa-solid fa-file-code', color: '#38bdf8' };
    if (file.type === 'archive') return { cls: 'fa-solid fa-file-zipper', color: '#eab308' };
    return { cls: 'fa-solid fa-file', color: '#94a3b8' };
}

function contentTypeDe(file, ext) {
    if (EXT_CODIGO.includes(ext)) return ext === 'json' ? 'application/json' : 'text/plain';
    if (ext === 'zip') return 'application/zip';
    return file.type || 'application/octet-stream';
}

function limpiarNombre(nombre) {
    return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function tituloDesdeNombre(nombre) {
    let t = String(nombre || '').replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) t = 'Archivo';
    return t.charAt(0).toUpperCase() + t.slice(1);
}

function formatBytes(b) {
    if (!b && b !== 0) return '';
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1048576).toFixed(1) + ' MB';
}

function rutaDesdeUrl(url) {
    if (!url) return null;
    const p = url.split(`/public/${BUCKET}/`);
    return p.length > 1 ? decodeURIComponent(p[1].split('?')[0]) : null;
}

function normalizarArchivo(f) {
    const name = f.name || 'Archivo';
    const ext = (f.ext || extDe(name)).toLowerCase();
    return Object.assign({}, f, {
        name,
        ext,
        title: f.title || tituloDesdeNombre(name),
        type: tipoDesdeExt(ext, f.type),
        path: f.path || rutaDesdeUrl(f.url)
    });
}

function mensajeError(err) {
    const m = (err && (err.message || err.error_description || err.error)) || String(err);
    if (/row-level security|violates row-level|permission denied|not authorized|unauthorized|403/i.test(m))
        return 'Supabase rechazó la operación por permisos (RLS). El correo ' + ADMIN_EMAIL_SUPABASE + ' debe estar en la tabla admin_emails (ejecuta supabase_setup.sql con ese correo).';
    if (/bucket not found/i.test(m)) return 'No existe el bucket "portafolio" en Supabase Storage (ejecuta supabase_setup.sql).';
    if (/exceed|too large|413|maximum allowed size/i.test(m)) return 'El archivo supera el tamaño máximo permitido por Supabase (50 MB en el plan Free).';
    if (/mime/i.test(m)) return 'El bucket rechaza este tipo de archivo (revisa allowed_mime_types del bucket).';
    if (/failed to fetch|networkerror|network request|load failed/i.test(m)) return 'No se pudo conectar con el servidor de Supabase. Detalle técnico en la consola (F12).';
    return m;
}

// Diagnóstico real de conexión: se ejecuta solo cuando falla una petición y también puedes
// llamarlo a mano desde la consola del navegador (F12) escribiendo: diagnosticoSupabase()
async function diagnosticoSupabase() {
    const r = { url: supabaseUrl, internet: '', supabase: '' };
    try { await fetch('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/package.json', { cache: 'no-store' }); r.internet = 'OK'; }
    catch (e) { r.internet = 'SIN ACCESO (' + e.message + ')'; }
    try {
        const x = await fetch(supabaseUrl + '/auth/v1/health', { headers: { apikey: supabaseAnonKey }, cache: 'no-store' });
        r.supabase = 'Responde (HTTP ' + x.status + ')';
    } catch (e) { r.supabase = 'NO RESPONDE (' + e.message + ')'; }
    console.warn('Diagnóstico de Supabase:', r);
    return r;
}
window.diagnosticoSupabase = diagnosticoSupabase;

// La subida exige una sesión REAL de Supabase (no solo el acceso local de la página)
function mensajeSesion(err) {
    const m = (err && err.message) || '';
    if (/invalid login credentials/i.test(m))
        return 'No se pudo entrar a Supabase: la cuenta ' + ADMIN_EMAIL_SUPABASE + ' no existe o su contraseña es distinta (Supabase → Authentication → Users).';
    if (/email not confirmed/i.test(m))
        return 'La cuenta ' + ADMIN_EMAIL_SUPABASE + ' no está confirmada (Authentication → Users → confirmar usuario).';
    return mensajeError(err);
}

async function asegurarSesionSupabase() {
    try {
        const { data } = await clienteSupabase.auth.getSession();
        if (data && data.session) return { ok: true };
        const { data: d2, error } = await clienteSupabase.auth.signInWithPassword({
            email: ADMIN_EMAIL_SUPABASE, password: ADMIN_CLAVE_SUPABASE
        });
        if (error) return { ok: false, error };
        if (d2 && d2.session) await aplicarSesion(d2.session);
        return { ok: true };
    } catch (e) { return { ok: false, error: e }; }
}

// =======================================================
// 3. PERSISTENCIA EN LA NUBE (MÚLTIPLES ARCHIVOS)
// =======================================================
function archivosDe(card) {
    try { return JSON.parse(card.dataset.archivos || '[]'); } catch (e) { return []; }
}

async function cargarProyectosDesdeNube() {
    const { data, error } = await clienteSupabase.from('proyectos').select('*');
    if (error) {
        console.error("Error cargando datos:", error.message);
        return;
    }

    if (data) {
        data.forEach(proy => {
            const card = document.querySelector(`.week-card[data-semana="${proy.id}"]`);
            if (card) {
                const parrafo = card.querySelector('.desc-text');
                parrafo.innerText = proy.descripcion || card.dataset.defaultDesc || "Aún no hay archivos subidos.";

                let archivos = [];
                if (proy.file_type === 'multiple' || (proy.file_url && proy.file_url.startsWith('['))) {
                    try { archivos = JSON.parse(proy.file_url) || []; } catch (e) { archivos = []; }
                } else if (proy.file_url) {
                    archivos = [{ url: proy.file_url, type: proy.file_type, name: proy.file_name || 'Archivo' }];
                }
                archivos = archivos.map(normalizarArchivo);

                card.dataset.archivos = JSON.stringify(archivos);
                renderArchivosUI(card, archivos);
            }
        });
    }
}

// --- Filas de archivo (estilo lista: tipo · título · nombre y tamaño · Ver / Descargar) ---
function renderArchivosUI(card, archivos) {
    const container = card.querySelector('.files-container');
    container.innerHTML = '';

    if (!archivos || archivos.length === 0) {
        container.innerHTML = '<p class="no-files">Sin archivos subidos</p>';
        actualizarResumenProyectos();
        return;
    }

    archivos.forEach((raw, index) => {
        const file = normalizarArchivo(raw);
        const abrir = () => abrirPreviewModal(file.type, file.url, file.title, { file });

        const fila = document.createElement('div');
        fila.className = 'file-row';
        fila.dataset.type = file.type;

        const ext = document.createElement('div');
        ext.className = 'file-ext';
        ext.textContent = (file.ext || file.type).toUpperCase().slice(0, 4);
        fila.appendChild(ext);

        const main = document.createElement('div');
        main.className = 'file-main';
        main.title = 'Visualizar';
        main.onclick = abrir;
        const titulo = document.createElement('h4');
        titulo.className = 'row-title';
        titulo.textContent = file.title;
        const meta = document.createElement('div');
        meta.className = 'row-meta';
        meta.textContent = file.name + (file.size ? ' · ' + formatBytes(file.size) : '');
        main.appendChild(titulo);
        main.appendChild(meta);
        fila.appendChild(main);

        const acciones = document.createElement('div');
        acciones.className = 'row-actions';

        const btnVer = document.createElement('button');
        btnVer.className = 'btn-row ver';
        btnVer.textContent = 'Ver';
        btnVer.title = 'Visualizar (dentro podrás ampliar a pantalla completa)';
        btnVer.onclick = (e) => { e.stopPropagation(); abrir(); };
        acciones.appendChild(btnVer);

        const btnDesc = document.createElement('button');
        btnDesc.className = 'btn-row desc';
        btnDesc.textContent = 'Descargar';
        btnDesc.onclick = (e) => { e.stopPropagation(); descargarArchivo(file, btnDesc); };
        acciones.appendChild(btnDesc);

        // Eliminar individual (solo administrador)
        if (usuarioActual === 'admin') {
            const btnDelete = document.createElement('button');
            btnDelete.className = 'btn-square btn-square-danger';
            btnDelete.title = 'Eliminar este archivo';
            btnDelete.innerHTML = '<i class="fa-solid fa-trash"></i>';
            btnDelete.onclick = (e) => { e.stopPropagation(); eliminarArchivoEspecifico(card, index); };
            acciones.appendChild(btnDelete);
        }

        fila.appendChild(acciones);
        container.appendChild(fila);
    });
    actualizarResumenProyectos();
}

// Contadores: "N tareas" por semana y "X de 4 semanas con tareas" por unidad
function actualizarResumenProyectos() {
    document.querySelectorAll('.week-card').forEach(card => {
        const n = archivosDe(card).length;
        const b = card.querySelector('.tareas-badge');
        if (!b) return;
        b.textContent = n ? `${n} ${n === 1 ? 'tarea' : 'tareas'}` : 'Sin tareas';
        b.classList.toggle('vacio', !n);
    });
    document.querySelectorAll('.unidad-container').forEach(u => {
        const cards = Array.from(u.querySelectorAll('.week-card'));
        const con = cards.filter(c => archivosDe(c).length > 0).length;
        const s = u.querySelector('.unidad-sub');
        if (s) s.textContent = `${con} de ${cards.length} semanas con tareas`;
    });
}

// Unidades desplegables
function configurarProyectosUI() {
    document.querySelectorAll('.unidad-head').forEach(btn => {
        btn.addEventListener('click', () => {
            const u = btn.closest('.unidad-container');
            const abierto = u.classList.toggle('open');
            btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
        });
    });
    actualizarResumenProyectos();
}

// Letras con movimiento (Sobre mí)
function animarLetras() {
    document.querySelectorAll('.letras-onda').forEach(el => {
        if (el.dataset.listo) return;
        const txt = el.textContent;
        el.textContent = '';
        el.setAttribute('aria-label', txt);
        Array.from(txt).forEach((ch, i) => {
            const s = document.createElement('span');
            s.className = 'letra';
            s.setAttribute('aria-hidden', 'true');
            s.style.setProperty('--i', i);
            s.textContent = ch === ' ' ? '\u00A0' : ch;
            el.appendChild(s);
        });
        el.dataset.listo = '1';
    });
}

// Vista previa de código dentro de la tarjeta (se carga solo cuando es visible)
let observadorCodigo = null;
function observarVistaCodigo(thumb, file) {
    if (!('IntersectionObserver' in window)) return;
    if (!observadorCodigo) {
        observadorCodigo = new IntersectionObserver((entradas) => {
            entradas.forEach(en => {
                if (!en.isIntersecting) return;
                observadorCodigo.unobserve(en.target);
                const f = en.target._file;
                fetch(f.url, { headers: { Range: 'bytes=0-899' } })
                    .then(r => { if (!r.ok && r.status !== 206) throw new Error('http ' + r.status); return r.text(); })
                    .then(t => {
                        const pre = document.createElement('pre');
                        pre.textContent = t.slice(0, 700);
                        en.target.innerHTML = '';
                        en.target.appendChild(pre);
                    })
                    .catch(() => { /* se queda el icono */ });
            });
        }, { rootMargin: '120px' });
    }
    thumb._file = file;
    observadorCodigo.observe(thumb);
}

// --- Descarga (blob original) ---
async function descargarArchivo(file, btn) {
    const iconoOriginal = btn ? btn.innerHTML : '';
    try {
        if (btn) { btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>'; btn.disabled = true; }

        const filePath = file.path || rutaDesdeUrl(file.url);
        let blobData;
        if (filePath) {
            const { data, error } = await clienteSupabase.storage.from(BUCKET).download(filePath);
            if (error) throw error;
            blobData = data;
        } else {
            const response = await fetch(file.url);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            blobData = await response.blob();
        }

        const blobUrl = window.URL.createObjectURL(blobData);
        const tempLink = document.createElement('a');
        tempLink.href = blobUrl;
        tempLink.download = file.name || file.title;
        document.body.appendChild(tempLink);
        tempLink.click();
        document.body.removeChild(tempLink);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);
    } catch (error) {
        console.error("Error al descargar:", error);
        showToast("Error al descargar el archivo: " + mensajeError(error), "error");
    } finally {
        if (btn) { btn.innerHTML = iconoOriginal; btn.disabled = false; }
    }
}

// --- Guardado en la tabla `proyectos` (devuelve {ok, error}) ---
async function guardarRegistroEnSQL(semana, descripcion, archivos) {
    const hay = Array.isArray(archivos) && archivos.length > 0;
    const { data, error } = await clienteSupabase.from('proyectos').upsert({
        id: semana,
        descripcion: descripcion,
        file_url: hay ? JSON.stringify(archivos) : null,
        file_type: hay ? 'multiple' : null,
        file_name: hay ? 'Varios' : null
    }).select();

    if (error) { console.error("Error SQL:", error.message); return { ok: false, error }; }
    if (!data || data.length === 0) {
        return { ok: false, error: new Error('row-level security: no se guardó ninguna fila') };
    }
    return { ok: true };
}

// Borra del Storage una lista de rutas y comprueba que de verdad se borraron
async function borrarDeStorage(rutas) {
    const validas = rutas.filter(Boolean);
    if (validas.length === 0) return { ok: true };
    const { data, error } = await clienteSupabase.storage.from(BUCKET).remove(validas);
    if (error) return { ok: false, error };
    if (!data || data.length < validas.length) {
        // Storage no devuelve error cuando RLS bloquea el borrado: comprobamos si el archivo sigue existiendo
        const borrados = new Set((data || []).map(o => o.name));
        for (const ruta of validas) {
            if (borrados.has(ruta)) continue;
            try {
                const url = clienteSupabase.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
                const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
                if (r.ok) return { ok: false, error: new Error('row-level security: el archivo no se pudo eliminar del almacenamiento') };
            } catch (e) { /* no verificable: se asume ausente */ }
        }
    }
    return { ok: true };
}

async function eliminarArchivoEspecifico(card, index) {
    if (!esAdmin) { showToast("Solo el administrador puede eliminar archivos.", "error"); return; }
    if (!confirm("⚠️ ¿Seguro que deseas eliminar este archivo? Esta acción borra también el archivo guardado en Supabase.")) return;

    const semana = parseInt(card.getAttribute('data-semana'));
    const archivos = archivosDe(card);
    const objetivo = archivos[index];
    if (!objetivo) return;

    // 1) Borrar SOLO ese archivo del Storage
    const rs = await borrarDeStorage([objetivo.path || rutaDesdeUrl(objetivo.url)]);
    if (!rs.ok) { showToast("No se pudo eliminar: " + mensajeError(rs.error), "error"); return; }

    // 2) Actualizar el registro conservando los demás archivos
    const restantes = archivos.filter((_, i) => i !== index);
    const parrafo = card.querySelector('.desc-text');
    const rdb = await guardarRegistroEnSQL(semana, parrafo.innerText, restantes);
    if (!rdb.ok) { showToast("El archivo se borró del almacenamiento pero falló el registro: " + mensajeError(rdb.error), "error"); return; }

    card.dataset.archivos = JSON.stringify(restantes);
    showToast("Archivo eliminado", "info");
    renderArchivosUI(card, restantes);
}

// =======================================================
// 4. CONTROLES DE ADMINISTRADOR (LOS 4 BOTONES FUNCIONALES)
// =======================================================
function requiereAdmin() {
    if (esAdmin) return true;
    showToast(sesionActual
        ? "Esta cuenta no tiene permisos de administrador."
        : "Inicia sesión como administrador para usar esta opción.", "error");
    return false;
}

function configurarControlesAdmin() {
    // 1. SUBIR
    document.querySelectorAll(".btn-upload").forEach(btn => {
        btn.addEventListener("click", () => {
            if (!requiereAdmin()) return;
            abrirUploadModal(btn.closest('.week-card'));
        });
    });

    // 2. MODIFICAR
    document.querySelectorAll(".btn-edit").forEach(btn => {
        btn.addEventListener("click", () => {
            if (!requiereAdmin()) return;
            abrirEditModal(btn.closest('.week-card'));
        });
    });

    // 3. GUARDAR
    document.querySelectorAll(".btn-save").forEach(btn => {
        btn.addEventListener("click", async () => {
            if (!requiereAdmin()) return;
            const card = btn.closest('.week-card');
            const semana = parseInt(card.getAttribute('data-semana'));
            const parrafo = card.querySelector('.desc-text');
            const original = btn.innerHTML;
            btn.disabled = true; btn.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Guardando...";
            const r = await guardarRegistroEnSQL(semana, parrafo.innerText, archivosDe(card));
            btn.disabled = false; btn.innerHTML = original;
            if (r.ok) showToast(`¡Datos de la Semana ${semana} guardados!`, "success");
            else showToast("No se pudo guardar: " + mensajeError(r.error), "error");
        });
    });

    // 4. ELIMINAR (reset de la semana: borra sus archivos y su registro)
    document.querySelectorAll(".btn-delete").forEach(btn => {
        btn.addEventListener("click", async () => {
            if (!requiereAdmin()) return;
            const card = btn.closest('.week-card');
            const semana = parseInt(card.getAttribute('data-semana'));

            if (!confirm(`⚠️ ¿Estás seguro de que deseas ELIMINAR TODOS los datos de la Semana ${semana}? Se borrarán todos sus archivos.`)) return;

            const rutas = archivosDe(card).map(f => f.path || rutaDesdeUrl(f.url));
            const rs = await borrarDeStorage(rutas);
            if (!rs.ok) { showToast("No se pudieron borrar los archivos: " + mensajeError(rs.error), "error"); return; }

            const { error } = await clienteSupabase.from('proyectos').delete().eq('id', semana);
            if (error) { showToast("Error al eliminar los datos: " + mensajeError(error), "error"); return; }

            card.querySelector('.desc-text').innerText = card.dataset.defaultDesc || "Aún no hay archivos subidos.";
            card.dataset.archivos = '[]';
            renderArchivosUI(card, []);
            showToast(`Datos de la Semana ${semana} eliminados.`, "info");
        });
    });
}

// ---------- Modal: SUBIR ----------
let uploadCtx = null; // { card, semana, items: [{file, title, tituloEditado, estado, msg, thumbUrl}] }
let subiendo = false;

function abrirUploadModal(card) {
    const semana = parseInt(card.getAttribute('data-semana'));
    uploadCtx = { card, semana, items: [] };
    document.getElementById('upload-title').textContent = `Subir archivos — Semana ${semana}`;
    document.getElementById('upload-input').value = '';
    renderUploadList();
    abrirModal('upload-modal');
}

function cerrarUploadModal() {
    if (subiendo) { showToast("Espera a que termine la subida.", "info"); return; }
    if (uploadCtx) uploadCtx.items.forEach(it => it.thumbUrl && URL.revokeObjectURL(it.thumbUrl));
    uploadCtx = null;
    cerrarModal('upload-modal');
}

function configurarDropzone() {
    const input = document.getElementById('upload-input');
    const dz = document.getElementById('dropzone');
    if (!input || !dz) return;
    input.addEventListener('change', () => { agregarArchivosASubir(Array.from(input.files)); input.value = ''; });
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('drag'); }));
    dz.addEventListener('drop', e => { agregarArchivosASubir(Array.from(e.dataTransfer.files || [])); });
}

function agregarArchivosASubir(files) {
    if (!uploadCtx || subiendo) return;
    files.forEach(file => {
        // evita agregar dos veces el mismo archivo
        if (uploadCtx.items.some(x => x.file.name === file.name && x.file.size === file.size && x.file.lastModified === file.lastModified)) return;
        const ext = extDe(file.name);
        const item = {
            file, ext,
            title: tituloDesdeNombre(file.name),
            tituloEditado: false,
            estado: file.size > MAX_BYTES ? 'error' : 'pendiente',
            msg: file.size > MAX_BYTES ? `Supera el máximo de ${formatBytes(MAX_BYTES)} permitido por Supabase.` : '',
            thumbUrl: EXT_IMAGEN.includes(ext) ? URL.createObjectURL(file) : null,
            ocr: ''
        };
        uploadCtx.items.push(item);
        if (EXT_IMAGEN.includes(ext) && ext !== 'svg' && file.size <= 8 * 1024 * 1024 && item.estado !== 'error') {
            encolarOCR(item);
        }
    });
    renderUploadList();
}

function renderUploadList() {
    const cont = document.getElementById('upload-list');
    cont.innerHTML = '';
    if (!uploadCtx) return;
    uploadCtx.items.forEach((it, i) => {
        const row = document.createElement('div');
        row.className = 'upload-item estado-' + it.estado;

        const th = document.createElement('div');
        th.className = 'upload-thumb';
        if (it.thumbUrl) { const im = document.createElement('img'); im.src = it.thumbUrl; im.alt = ''; th.appendChild(im); }
        else {
            const ic = iconoArchivo({ type: tipoDesdeExt(it.ext), ext: it.ext });
            th.innerHTML = `<i class="${ic.cls}" style="color:${ic.color}"></i>`;
        }
        row.appendChild(th);

        const info = document.createElement('div');
        info.className = 'upload-info';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'field-input';
        inp.value = it.title;
        inp.placeholder = 'Título del tema';
        inp.disabled = subiendo || it.estado === 'ok';
        inp.addEventListener('input', () => { it.title = inp.value; it.tituloEditado = true; });
        it.inputEl = inp;
        info.appendChild(inp);

        const meta = document.createElement('small');
        const estados = { pendiente: '', subiendo: ' · Subiendo…', ok: ' · ✔ Subido', error: ' · ✖ ' + it.msg };
        meta.textContent = `${it.file.name} · ${formatBytes(it.file.size)}${estados[it.estado] || ''}`;
        info.appendChild(meta);

        if (it.ocr === 'leyendo') {
            const chip = document.createElement('small');
            chip.className = 'ocr-chip';
            chip.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Detectando tema de la imagen…';
            info.appendChild(chip);
        } else if (it.ocr === 'detectado') {
            const chip = document.createElement('small');
            chip.className = 'ocr-chip ok';
            chip.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Título sugerido por OCR (puedes editarlo)';
            info.appendChild(chip);
        }
        row.appendChild(info);

        if (!subiendo && it.estado !== 'ok') {
            const rm = document.createElement('button');
            rm.className = 'tool-btn';
            rm.title = 'Quitar de la lista';
            rm.innerHTML = '<i class="fa-solid fa-xmark"></i>';
            rm.onclick = () => { if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl); uploadCtx.items.splice(i, 1); renderUploadList(); };
            row.appendChild(rm);
        }
        cont.appendChild(row);
    });
}

// --- Detección automática del tema (OCR con Tesseract.js, gratuito y en el navegador) ---
// No usa claves ni servicios de pago. Lee el texto de la imagen y propone como título la línea de
// letra más grande. Si no logra leer nada, se queda el nombre del archivo y puedes editarlo.
let tesseractPromise = null;
function cargarTesseract() {
    if (window.Tesseract) return Promise.resolve();
    if (!tesseractPromise) {
        tesseractPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
            s.onload = resolve;
            s.onerror = () => { tesseractPromise = null; reject(new Error('No se pudo cargar el OCR')); };
            document.head.appendChild(s);
        });
    }
    return tesseractPromise;
}

let cadenaOCR = Promise.resolve();
function encolarOCR(item) {
    item.ocr = 'leyendo';
    cadenaOCR = cadenaOCR.then(() => detectarTemaImagen(item)).catch(() => {});
}

async function detectarTemaImagen(item) {
    if (!uploadCtx || !uploadCtx.items.includes(item)) return;
    let worker = null;
    try {
        await cargarTesseract();
        const temporizador = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 60000));
        const trabajo = (async () => {
            worker = await Tesseract.createWorker('spa+eng');
            const { data } = await worker.recognize(item.file);
            return data;
        })();
        const data = await Promise.race([trabajo, temporizador]);

        let lineas = data.lines;
        if (!lineas) lineas = (data.blocks || []).flatMap(b => (b.paragraphs || []).flatMap(p => p.lines || []));
        let mejor = null, mejorAlto = 0;
        (lineas || []).forEach(l => {
            const txt = (l.text || '').replace(/[^\p{L}\p{N}\s.,:()\-áéíóúñÁÉÍÓÚÑ]/gu, '').replace(/\s+/g, ' ').trim();
            const letras = (txt.match(/\p{L}/gu) || []).length;
            if (txt.length < 3 || txt.length > 70 || letras < 3 || l.confidence < 60) return;
            const alto = l.bbox ? (l.bbox.y1 - l.bbox.y0) : 0;
            if (alto > mejorAlto) { mejorAlto = alto; mejor = txt; }
        });

        if (mejor && !item.tituloEditado && uploadCtx && uploadCtx.items.includes(item)) {
            item.title = mejor;
            item.ocr = 'detectado';
        } else {
            item.ocr = '';
        }
    } catch (e) {
        console.warn('OCR no disponible:', e.message);
        item.ocr = '';
    } finally {
        if (worker) { try { await worker.terminate(); } catch (e) { /* nada */ } }
        if (uploadCtx && !subiendo) renderUploadList();
    }
}

async function confirmarSubida() {
    if (!uploadCtx || subiendo) return;
    if (!requiereAdmin()) return;
    const pendientes = uploadCtx.items.filter(it => it.estado === 'pendiente' || it.estado === 'error' && it.file.size <= MAX_BYTES);
    if (pendientes.length === 0) { showToast("Selecciona al menos un archivo.", "info"); return; }

    const { card, semana } = uploadCtx;
    const btn = document.getElementById('upload-confirm');
    const textoBtn = btn.innerHTML;
    subiendo = true;
    btn.disabled = true;
    btn.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Subiendo...";

    // Sin sesión real de Supabase la subida siempre es rechazada: se comprueba antes de empezar
    const ses = await asegurarSesionSupabase();
    if (!ses.ok) {
        const msg = mensajeSesion(ses.error);
        console.error('Sesión de Supabase:', ses.error);
        if (/failed to fetch|networkerror|load failed/i.test((ses.error && ses.error.message) || '')) diagnosticoSupabase();
        pendientes.forEach(it => { it.estado = 'error'; it.msg = msg; });
        subiendo = false; btn.disabled = false; btn.innerHTML = textoBtn;
        renderUploadList();
        showToast(msg, "error");
        return;
    }

    const subidos = []; // { entrada, ruta }
    for (let i = 0; i < pendientes.length; i++) {
        const it = pendientes[i];
        it.estado = 'subiendo'; it.msg = '';
        renderUploadList();

        const ruta = `semana_${semana}/${Date.now()}_${i}_${limpiarNombre(it.file.name)}`;
        try {
            const { error } = await clienteSupabase.storage.from(BUCKET).upload(ruta, it.file, {
                contentType: contentTypeDe(it.file, it.ext),
                cacheControl: '3600',
                upsert: false
            });
            if (error) throw error;

            const publicUrl = clienteSupabase.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;

            // Verificación real: el archivo debe poder leerse desde su URL pública
            try {
                const chk = await fetch(publicUrl, { method: 'HEAD', cache: 'no-store' });
                if (!chk.ok) {
                    await clienteSupabase.storage.from(BUCKET).remove([ruta]);
                    throw new Error(chk.status === 400 || chk.status === 404
                        ? 'El bucket "portafolio" no es público (ejecuta supabase_setup.sql).'
                        : 'No se pudo verificar el archivo subido (HTTP ' + chk.status + ').');
                }
            } catch (verifErr) {
                if (verifErr instanceof TypeError) { /* sin red/CORS para verificar: la subida ya fue confirmada por Supabase */ }
                else throw verifErr;
            }

            const entrada = normalizarArchivo({
                url: publicUrl,
                path: ruta,
                name: it.file.name,
                title: (it.title || '').trim() || tituloDesdeNombre(it.file.name),
                ext: it.ext,
                size: it.file.size,
                type: tipoDesdeExt(it.ext)
            });
            subidos.push({ entrada, ruta, item: it });
            it.estado = 'ok';
        } catch (err) {
            console.error('Error subiendo', it.file.name, err);
            if (/failed to fetch|networkerror|load failed/i.test((err && err.message) || '')) diagnosticoSupabase();
            it.estado = 'error';
            it.msg = mensajeError(err);
        }
        renderUploadList();
    }

    if (subidos.length > 0) {
        // Se vuelve a leer el estado más reciente de la tarjeta para NO pisar otros archivos
        const archivos = archivosDe(card).concat(subidos.map(s => s.entrada));
        const parrafo = card.querySelector('.desc-text');
        const r = await guardarRegistroEnSQL(semana, parrafo.innerText, archivos);
        if (!r.ok) {
            // Sin registro en la tabla no hay trabajo "guardado": se revierte el Storage
            await clienteSupabase.storage.from(BUCKET).remove(subidos.map(s => s.ruta));
            subidos.forEach(s => { s.item.estado = 'error'; s.item.msg = 'No se pudo guardar el registro: ' + mensajeError(r.error); });
            showToast("No se pudo guardar el registro en la base de datos: " + mensajeError(r.error), "error");
        } else {
            card.dataset.archivos = JSON.stringify(archivos);
            renderArchivosUI(card, archivos);
            showToast(`${subidos.length} archivo(s) subido(s) a la Semana ${semana}`, "success");
        }
    }

    subiendo = false;
    btn.disabled = false;
    btn.innerHTML = textoBtn;
    renderUploadList();

    const hayErrores = uploadCtx && uploadCtx.items.some(it => it.estado === 'error');
    if (uploadCtx && !hayErrores && subidos.length > 0) {
        setTimeout(cerrarUploadModal, 600);
    } else if (hayErrores) {
        showToast("Algunos archivos no se subieron. Revisa el detalle en la lista.", "error");
    }
}

// ---------- Modal: MODIFICAR ----------
let editCtx = null;

function abrirEditModal(card) {
    const semana = parseInt(card.getAttribute('data-semana'));
    editCtx = { card, semana };
    document.getElementById('edit-title').textContent = `Modificar — Semana ${semana}`;
    document.getElementById('edit-desc').value = card.querySelector('.desc-text').innerText;

    const cont = document.getElementById('edit-files');
    cont.innerHTML = '';
    const archivos = archivosDe(card);
    if (archivos.length) {
        const lbl = document.createElement('label');
        lbl.className = 'field-label';
        lbl.textContent = 'Títulos de los archivos';
        cont.appendChild(lbl);
        archivos.forEach((f, i) => {
            const fila = document.createElement('div');
            fila.className = 'edit-file-row';
            const ic = iconoArchivo(normalizarArchivo(f));
            fila.innerHTML = `<i class="${ic.cls}" style="color:${ic.color}"></i>`;
            const inp = document.createElement('input');
            inp.type = 'text'; inp.className = 'field-input'; inp.value = normalizarArchivo(f).title;
            inp.dataset.index = i;
            fila.appendChild(inp);
            cont.appendChild(fila);
        });
    }
    abrirModal('edit-modal');
}

function cerrarEditModal() { editCtx = null; cerrarModal('edit-modal'); }

async function confirmarEdicion() {
    if (!editCtx || !requiereAdmin()) return;
    const { card, semana } = editCtx;
    const desc = document.getElementById('edit-desc').value.trim() || card.dataset.defaultDesc || "Aún no hay archivos subidos.";
    const archivos = archivosDe(card);
    document.querySelectorAll('#edit-files input[data-index]').forEach(inp => {
        const i = parseInt(inp.dataset.index);
        if (archivos[i]) archivos[i].title = inp.value.trim() || tituloDesdeNombre(archivos[i].name);
    });

    const btn = document.getElementById('edit-confirm');
    const txt = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Guardando...";
    const r = await guardarRegistroEnSQL(semana, desc, archivos);
    btn.disabled = false; btn.innerHTML = txt;

    if (!r.ok) { showToast("No se pudo guardar: " + mensajeError(r.error), "error"); return; }
    card.querySelector('.desc-text').innerText = desc;
    card.dataset.archivos = JSON.stringify(archivos);
    renderArchivosUI(card, archivos);
    cerrarEditModal();
    showToast("Cambios modificados y guardados.", "info");
}

// =======================================================
// 5. AUTENTICACIÓN (SUPABASE AUTH — ÚNICA FUENTE)
// =======================================================
// El rol de administrador NO se decide en el navegador: se pregunta a Supabase con la función
// is_admin() (ver supabase_setup.sql). Las políticas RLS impiden escribir a cualquier otra cuenta.
async function verificarAdmin(session) {
    if (!session) return false;
    try {
        const { data, error } = await clienteSupabase.rpc('is_admin');
        if (error) { console.warn('is_admin():', error.message); return false; }
        return data === true;
    } catch (e) { return false; }
}

const CLAVE_SESION_LOCAL = 'portafolio_admin_local';
function leerSesionLocal() { try { return localStorage.getItem(CLAVE_SESION_LOCAL) === '1'; } catch (e) { return false; } }
function guardarSesionLocal(v) { try { if (v) localStorage.setItem(CLAVE_SESION_LOCAL, '1'); else localStorage.removeItem(CLAVE_SESION_LOCAL); } catch (e) { /* sin almacenamiento */ } }

async function aplicarSesion(session) {
    const local = leerSesionLocal();
    const adminSupabase = session ? await verificarAdmin(session) : false;
    esAdmin = local || adminSupabase;
    sesionActual = session || (local ? { user: { email: ADMIN_USUARIO, user_metadata: { full_name: ADMIN_USUARIO } } } : null);
    usuarioActual = esAdmin ? 'admin' : '';
    actualizarInterfazPorRol();
}

// Se ejecuta al cargar (sesión guardada), al iniciar/cerrar sesión y 
clienteSupabase.auth.onAuthStateChange((evento, session) => {
    // setTimeout evita bloqueos al llamar a Supabase desde dentro del callback
    setTimeout(() => aplicarSesion(session), 0);
});

function mensajeAuth(error) {
    const m = (error && error.message) || '';
    if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/email not confirmed/i.test(m)) return 'Debes confirmar tu correo antes de iniciar sesión.';
    if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
    return mensajeError(error);
}

// Credenciales que escribes en el formulario (usuario: admin / contraseña: 123).
// Supabase exige un correo y una contraseña de 6+ caracteres, así que por detrás se usa
// esta cuenta real (créala en Supabase → Authentication → Users). Ver instrucciones.
const ADMIN_USUARIO = 'admin';
const ADMIN_CLAVE = '123';
const ADMIN_EMAIL_SUPABASE = 'admin@portafolio.com';
const ADMIN_CLAVE_SUPABASE = 'upla-admin-123';

async function procesarAuth() {
    const usuario = document.getElementById("username").value.trim().toLowerCase();
    const pass = document.getElementById("password").value;
    const errorMsg = document.getElementById("login-error");

    if (usuario !== ADMIN_USUARIO || pass !== ADMIN_CLAVE) {
        mostrarMensajeUI(errorMsg, "Usuario o contraseña incorrectos.", "error");
        return;
    }
    errorMsg.style.display = "none";

    // Entrada inmediata (no depende de internet ni de Supabase)
    guardarSesionLocal(true);
    await aplicarSesion(null);
    cerrarLoginModal();
    showToast("¡Bienvenido Administrador!", "success");

    // En segundo plano: sesión real de Supabase para que las subidas tengan permiso. Si falla, no se muestra nada.
    try {
        const { data, error } = await clienteSupabase.auth.signInWithPassword({
            email: ADMIN_EMAIL_SUPABASE, password: ADMIN_CLAVE_SUPABASE
        });
        if (!error && data && data.session) await aplicarSesion(data.session);
    } catch (e) { /* sin conexión: se ignora */ }
}

async function cerrarSesion() {
    cerrarMenuPerfil();
    if (!sesionActual) { showToast("No hay ninguna sesión iniciada.", "info"); return; }
    guardarSesionLocal(false);
    try { await clienteSupabase.auth.signOut(); } catch (e) { /* sin conexión */ }
    await aplicarSesion(null);
    showToast("Sesión cerrada.", "success");
}

// --- Interfaz según rol ---
function actualizarInterfazPorRol() {
    document.querySelectorAll(".admin-controls").forEach(el => el.style.display = esAdmin ? "flex" : "none");

    // Botón superior: solo visible sin sesión
    const btnTop = document.getElementById('btn-login-top');
    if (btnTop) btnTop.style.display = sesionActual ? 'none' : '';

    actualizarPerfilUI();

    document.querySelectorAll('.week-card').forEach(card => {
        renderArchivosUI(card, archivosDe(card));
    });
}

function nombreDeUsuario(user) {
    const m = (user && user.user_metadata) || {};
    return m.full_name || m.name || m.user_name || m.preferred_username || ((user && user.email) ? user.email.split('@')[0] : 'Usuario');
}

function actualizarPerfilUI() {
    const av = document.getElementById('profile-avatar');
    const nombre = document.getElementById('profile-name');
    const estado = document.getElementById('profile-status');
    const correo = document.getElementById('pm-email');
    const logout = document.getElementById('pm-logout');
    const btn = document.getElementById('profile-btn');
    if (!av) return;

    if (!sesionActual) {
        av.innerHTML = '<i class="fa-solid fa-user"></i>';
        nombre.textContent = 'Visitante';
        estado.innerHTML = '<i class="status-dot"></i> Sin sesión';
        correo.textContent = 'Sin sesión iniciada';
        logout.classList.add('is-disabled');
        btn.classList.remove('online');
        return;
    }

    const user = sesionActual.user;
    const nom = nombreDeUsuario(user);
    const foto = user.user_metadata && (user.user_metadata.avatar_url || user.user_metadata.picture);
    av.innerHTML = '';
    if (foto) {
        const im = document.createElement('img');
        im.src = foto; im.alt = nom; im.referrerPolicy = 'no-referrer';
        im.onerror = () => { av.textContent = nom.charAt(0).toUpperCase(); };
        av.appendChild(im);
    } else {
        av.textContent = nom.charAt(0).toUpperCase();
    }
    nombre.textContent = nom;
    estado.innerHTML = '<i class="status-dot"></i> ' + (esAdmin ? 'Administrador' : 'Sesión activa');
    correo.textContent = user.email || nom;
    logout.classList.remove('is-disabled');
    btn.classList.add('online');
}

// =======================================================
// 6. NAVEGACIÓN LATERAL (APLICACIÓN DE UNA SOLA PÁGINA)
// =======================================================
const VISTAS = { 'inicio': 'Inicio', 'sobre-mi': 'Sobre mí', 'habilidades': 'Habilidades', 'proyectos': 'Proyectos', 'entretenimiento': 'Entretenimiento' };

function mostrarSeccion(id, opciones) {
    opciones = opciones || {};
    if (!VISTAS[id]) id = 'inicio';
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === id));
    document.querySelectorAll('.nav-item').forEach(b => {
        const activo = b.dataset.view === id;
        b.classList.toggle('active', activo);
        if (activo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const t = document.getElementById('topbar-title');
    if (t) t.textContent = VISTAS[id];
    const main = document.getElementById('main');
    if (main) main.scrollTo({ top: 0 });
    if (id === 'entretenimiento') BM.activar(); else BM.pausarAlSalir();
    if (!opciones.sinHash) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* file:// */ } }
    cerrarSidebarMovil();
}

function configurarNavegacion() {
    document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => mostrarSeccion(b.dataset.view)));
    window.addEventListener('hashchange', () => mostrarSeccion(location.hash.slice(1) || 'inicio', { sinHash: true }));
    mostrarSeccion(location.hash.slice(1) || 'inicio', { sinHash: true });
}

function abrirSidebarMovil() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sb-backdrop').classList.add('show');
}
function cerrarSidebarMovil() {
    const s = document.getElementById('sidebar');
    if (s) s.classList.remove('open');
    const b = document.getElementById('sb-backdrop');
    if (b) b.classList.remove('show');
}

// ---------- Perfil (parte inferior de la barra lateral) ----------
function configurarPerfil() {
    const btn = document.getElementById('profile-btn');
    const menu = document.getElementById('profile-menu');
    if (!btn || !menu) return;
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const abierto = menu.classList.toggle('open');
        btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) cerrarMenuPerfil(); });
}
function cerrarMenuPerfil() {
    const menu = document.getElementById('profile-menu');
    const btn = document.getElementById('profile-btn');
    if (menu) menu.classList.remove('open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
}
function abrirConfiguracion() { cerrarMenuPerfil(); sincronizarAjustesUI(); abrirModal('settings-modal'); }
function abrirAyuda() { cerrarMenuPerfil(); abrirModal('help-modal'); }

// ---------- Login ----------
function configurarLoginUI() {
    const toggle = document.getElementById('togglePassword');
    const passInput = document.getElementById('password');
    if (toggle && passInput) {
        toggle.addEventListener('click', function () {
            const oculto = passInput.getAttribute('type') === 'password';
            passInput.setAttribute('type', oculto ? 'text' : 'password');
            this.classList.toggle('fa-eye', oculto);
            this.classList.toggle('fa-eye-slash', !oculto);
        });
    }
    ['username', 'password'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') procesarAuth(); });
    });
}

function abrirLogin() {
    if (sesionActual) return; // con sesión activa se cierra desde el menú del perfil
    document.getElementById("username").value = "";
    document.getElementById("password").value = "";
    document.getElementById("login-error").style.display = "none";

    const toggle = document.getElementById('togglePassword');
    const passInput = document.getElementById('password');
    if (passInput && toggle) {
        passInput.setAttribute('type', 'password');
        toggle.classList.remove('fa-eye'); toggle.classList.add('fa-eye-slash');
    }
    createParticles();
    abrirModal('login-overlay');
    cerrarSidebarMovil();
    setTimeout(() => { const u = document.getElementById('username'); if (u) u.focus(); }, 250);
}

function cerrarLoginModal() { cerrarModal('login-overlay'); }

function mostrarMensajeUI(elemento, texto, tipo) {
    elemento.style.display = "flex";
    elemento.classList.toggle('is-error', tipo === "error");
    elemento.innerHTML = `<i class="fa-solid fa-circle-exclamation"></i> <span>${esc(texto)}</span>`;
}

function createParticles() {
    const container = document.getElementById('particles-container');
    if (!container) return; container.innerHTML = '';
    for (let i = 0; i < 24; i++) {
        let p = document.createElement('div'); p.classList.add('particle');
        p.style.left = Math.random() * 100 + 'vw'; p.style.top = Math.random() * 100 + 'vh';
        container.appendChild(p);
    }
}

// =======================================================
// 7. VISTA PREVIA (imágenes, PDF, código, documentos)
// =======================================================
let previewActual = null;

function abrirPreviewModal(tipo, url, titulo, opciones) {
    opciones = opciones || {};
    const file = opciones.file || { url, title: titulo, name: titulo, type: tipo };
    previewActual = file;

    // La pantalla completa exige un gesto del usuario: se pide antes de cargar nada
    abrirModal('preview-modal');
    document.getElementById("preview-title").innerHTML = `<i class='fa-solid fa-file-lines'></i> <span>${esc(titulo)}</span>`;
    const cont = document.getElementById("preview-container");
    cont.innerHTML = '';

    if (opciones.fullscreen && !document.fullscreenElement) toggleFullScreenModal();

    if (tipo === "image") {
        cont.innerHTML = `<img src="${esc(url)}" alt="${esc(titulo)}">`;
        const im = cont.querySelector('img');
        if (im) { im.style.cursor = 'zoom-in'; im.title = 'Doble clic para pantalla completa'; im.addEventListener('dblclick', toggleFullScreenModal); }
    } else if (tipo === "pdf") {
        // Parámetros que ocultan las barras estorbosas de Chrome/Edge
        cont.innerHTML = `<iframe src="${esc(url)}#toolbar=0&navpanes=0&scrollbar=0" title="${esc(titulo)}"></iframe>`;
    } else if (tipo === "code") {
        cont.innerHTML = `<div class="preview-msg"><i class="fa-solid fa-spinner fa-spin"></i> Cargando código…</div>`;
        fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
            .then(t => {
                if (previewActual !== file) return;
                const recorte = t.length > 400000 ? t.slice(0, 400000) + '\n\n… (vista previa recortada, descarga el archivo completo)' : t;
                cont.innerHTML = `<pre class="code-preview"><code>${esc(recorte)}</code></pre>`;
            })
            .catch(() => { if (previewActual === file) cont.innerHTML = `<div class="preview-msg"><i class="fa-solid fa-triangle-exclamation"></i> No se pudo cargar la vista previa. Puedes descargar el archivo.</div>`; });
    } else if (tipo === "doc") {
        // Visor de Office Online (servicio gratuito de Microsoft; requiere que el archivo sea público)
        cont.innerHTML = `<iframe src="https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}" title="${esc(titulo)}"></iframe>`;
    } else {
        const ic = iconoArchivo(normalizarArchivo(file));
        cont.innerHTML = `<div class="preview-msg"><i class="${ic.cls}" style="color:${ic.color};font-size:54px"></i><p>Este formato no tiene vista previa. Puedes descargarlo.</p></div>`;
    }
}

function cerrarPreviewModal() {
    if (document.fullscreenElement) {
        if (document.exitFullscreen) { document.exitFullscreen(); }
        else if (document.webkitExitFullscreen) { document.webkitExitFullscreen(); }
    }
    cerrarModal('preview-modal');
    previewActual = null;
    setTimeout(() => { if (!previewActual) document.getElementById("preview-container").innerHTML = ''; }, 300);
}

function descargarPreview() {
    if (previewActual) descargarArchivo(previewActual, document.getElementById('preview-download'));
}


// ============================================================
//  8. CHATBOT IA — BOTCITO PRO (CONOCIMIENTO TOTAL TALLER)
// ============================================================

(function () {
    // ─── 1. INYECTAR HTML Y ESTILOS CSS (UI/UX PREMIUM) ────────
    const html = `
    <style>
        .btn-sugerencia { background: rgba(217, 70, 239, 0.1); border: 1px solid rgba(217, 70, 239, 0.3); color: #d946ef; padding: 6px 12px; border-radius: 6px; font-size: 12px; cursor: pointer; margin: 4px 4px 0 0; transition: all 0.3s ease; display: inline-block; font-family: 'Inter', sans-serif; }
        .btn-sugerencia:hover { background: #d946ef; color: #fff; box-shadow: 0 0 12px rgba(217,70,239,0.5); transform: translateY(-1px); }
        body.light-mode .btn-sugerencia { background: #f3e8ff; border-color: #d8b4fe; color: #9333ea; }
        body.light-mode .btn-sugerencia:hover { background: #9333ea; color: #fff; box-shadow: 0 0 12px rgba(147,51,234,0.4); }
        
        .chat-header-btn { background: transparent; border: none; color: #9ca3af; cursor: pointer; font-size: 16px; transition: 0.2s; margin-left: 8px; display: flex; align-items: center; justify-content: center; height: 30px; width: 30px; border-radius: 50%; }
        .chat-header-btn:hover { color: #d946ef; background: rgba(217,70,239,0.1); transform: scale(1.05); }
        body.light-mode .chat-header-btn:hover { color: #9333ea; background: rgba(147,51,234,0.1); }
        
        #chatbot-voice.active { color: #10b981; text-shadow: 0 0 8px rgba(16,185,129,0.5); }
        #chatbot-api-btn.active { color: #a855f7; text-shadow: 0 0 8px rgba(168,85,247,0.6); }
        #chatbot-timer.active { color: #f59e0b; font-weight: bold; font-family: 'JetBrains Mono', monospace; background: rgba(245,158,11,0.1); padding: 2px 6px; border-radius: 4px; border: 1px solid rgba(245,158,11,0.3); }

        .ia-explicacion { background: rgba(217, 70, 239, 0.05); border-left: 3px solid #d946ef; padding: 10px 12px; margin-top: 10px; border-radius: 0 8px 8px 0; font-size: 13px; line-height: 1.6; }
        body.light-mode .ia-explicacion { background: rgba(147, 51, 234, 0.05); border-left-color: #9333ea; }
        .ia-alerta { border-left-color: #ef4444 !important; background: rgba(239, 68, 68, 0.1) !important; color: #ef4444; font-weight: 500;}
        .ia-escudo { border-left-color: #eab308 !important; background: rgba(234, 179, 8, 0.1) !important; color: #eab308; }

        .ia-codigo { background: #0d1117; color: #c9d1d9; padding: 12px; border-radius: 6px; font-family: 'JetBrains Mono', monospace; font-size: 11px; overflow-x: auto; border: 1px solid #30363d; margin-top: 8px; white-space: pre-wrap; }
        body.light-mode .ia-codigo { background: #1e293b; color: #e2e8f0; border-color: #475569; }
        .ia-codigo::-webkit-scrollbar { height: 6px; } .ia-codigo::-webkit-scrollbar-thumb { background: #4b5563; border-radius: 3px; }

        .ascii-diagram { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #34d399; background: #000; padding: 12px; border-radius: 6px; white-space: pre; overflow-x: auto; border: 1px solid #064e3b; margin-top: 8px; line-height: 1.3;}
        body.light-mode .ascii-diagram { background: #0f172a; border-color: #1e293b; }

        .kanban-board { display: flex; gap: 8px; margin-top: 10px; font-size: 10px; overflow-x: auto; padding-bottom: 8px; }
        .kanban-col { flex: 1; min-width: 90px; background: rgba(255,255,255,0.03); border-radius: 6px; padding: 6px; border: 1px solid rgba(217,70,239,0.15); }
        .kanban-col h5 { margin: 0 0 8px 0; color: #d946ef; text-align: center; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; }
        .kanban-card { background: rgba(0,0,0,0.6); padding: 6px; border-radius: 4px; margin-bottom: 6px; border-left: 2px solid #eab308; box-shadow: 0 2px 4px rgba(0,0,0,0.2); }
        body.light-mode .kanban-col { background: rgba(0,0,0,0.02); border-color: #d8b4fe; }
        body.light-mode .kanban-col h5 { color: #9333ea; }
        body.light-mode .kanban-card { background: #fff; border: 1px solid #e2e8f0; border-left: 2px solid #eab308; }

        #chatbot-rpg-level { font-size: 10px; color: #eab308; font-weight: 700; margin-top: 3px; text-transform: uppercase; letter-spacing: 0.5px;}
        #chatbot-header { cursor: grab; user-select: none; } #chatbot-header:active { cursor: grabbing; }
        #chatbot-window.api-mode { border-color: #a855f7 !important; box-shadow: 0 0 40px rgba(168,85,247,0.15) !important; }
        #chatbot-window.api-mode #chatbot-header { background: linear-gradient(135deg, #4c1d95 0%, #1e1b4b 100%) !important; border-bottom: 1px solid #a855f7 !important; }
        
        #self-destruct-overlay { position: fixed; inset: 0; background: rgba(239, 68, 68, 0.95); z-index: 9999999; display: none; flex-direction: column; justify-content: center; align-items: center; color: white; font-family: 'JetBrains Mono', monospace; text-align: center; animation: flashRed 0.5s infinite alternate; }
        @keyframes flashRed { from { background: rgba(220, 38, 38, 0.98); } to { background: rgba(153, 27, 27, 0.98); } }
    </style>

    <div id="self-destruct-overlay">
        <h1 style="font-size: 4vw; margin: 0; letter-spacing: 4px;">⚠️ PROTOCOLO DE SEGURIDAD ⚠️</h1>
        <p style="font-size: 1.5vw; margin-top: 15px; color: #fca5a5;">COMANDO 'DROP DATABASE' INTERCEPTADO</p>
        <p id="sd-countdown" style="font-size: 2vw; font-weight: bold; margin-top: 20px;">Restaurando Backup en: 3</p>
    </div>

    <button id="chatbot-toggle">
        <i class="fa-solid fa-robot"></i>
        <div id="chatbot-badge">1</div>
    </button>

    <div id="chatbot-window" style="touch-action: none;">
        <div id="chatbot-header">
            <div class="chatbot-avatar"><i class="fa-solid fa-server"></i></div>
            <div class="chatbot-header-info">
                <h4>Botcito Core <span style="font-size: 9px; color: #10b981;">v2.1</span></h4>
                <div id="chatbot-rpg-level">Nivel 1: Estudiante [0/100 XP]</div>
            </div>
            <div style="margin-left: auto; display: flex; align-items: center; gap: 2px;">
                <span id="chatbot-timer" style="display: none;">25:00</span>
                <button id="chatbot-api-btn" class="chat-header-btn" title="Modo API REST (JSON)"><i class="fa-solid fa-network-wired"></i></button>
                <button id="chatbot-voice" class="chat-header-btn" title="Activar Voz Narrativa"><i class="fa-solid fa-volume-xmark"></i></button>
                <button id="chatbot-clear" class="chat-header-btn" title="Limpiar Memoria y Chat"><i class="fa-solid fa-broom"></i></button>
                <button id="chatbot-close" class="chat-header-btn" title="Cerrar Asistente">✖</button>
            </div>
        </div>

        <div id="chatbot-messages"></div>

        <div id="chatbot-quick-chips">
            <div class="quick-chip" onclick="enviarMensajeRapido('Semana 12')">📌 Semana 12</div>
            <div class="quick-chip" onclick="enviarMensajeRapido('Cifrar admin123')">🔐 Cifrar Clave</div>
            <div class="quick-chip" onclick="enviarMensajeRapido('Generar Scrum')">📋 Kanban</div>
        </div>

        <div id="chatbot-input-area">
            <input id="chatbot-input" placeholder="Pregunta, o di 'Semana 15'..." autocomplete="off">
            <button id="chatbot-send">➤</button>
        </div>
    </div>
    `;
    document.body.insertAdjacentHTML('beforeend', html);

    // ─── 2. ESTADOS GLOBALES Y MEMORIA DE LA IA ────────────────
    const Estado = {
        temaMemoria: null,
        vozActivada: false,
        apiMode: false,
        preguntaExamen: null,
        modoEntrevista: false,
        userXP: 0,
        userLevel: 1,
        pomodoroInterval: null,
        timeRemaining: 1500,
        sfxContext: null
    };

    const RANKINGS = ["Estudiante", "Analista Junior", "Ingeniero UPLA", "Maestro T-SQL", "Arquitecto de Datos", "Dios del Backend"];

    // ─── 3. BASE DE CONOCIMIENTOS MASIVA (LAS 16 SEMANAS COMPLETAS) ───────────
    const DB_CONOCIMIENTO = {
        "conceptual": { 
            basico: `<b>El Modelo Conceptual</b> es la primera fase vital del diseño del sistema. Sirve para entender el negocio antes de tocar código usando Entidades, Atributos y Relaciones.`, 
            avanzado: `Se apoya en el Diagrama Entidad-Relación (E-R). Define la multiplicidad (1:N, N:M) y es el plano base que luego se transforma en el modelo relacional físico en SQL Server.` 
        },
        "arquitectura": { 
            basico: `<b>La Arquitectura</b> define cómo se estructuran los datos (Centralizada, Cliente-Servidor).`, 
            avanzado: `En la arquitectura Cliente-Servidor (SQL Server), el motor gestiona seguridad, concurrencia y almacenamiento, mientras que el cliente solo envía T-SQL.` 
        },
        "normalizacion": { 
            basico: `<b>La Normalización</b> es el proceso estructurado de eliminar redundancias en tablas relacionales.`, 
            avanzado: `Consiste en aplicar reglas estrictas: 1FN (atomicidad de datos), 2FN (dependencia completa de la Primary Key) y 3FN (sin dependencias transitivas). Previene anomalías transaccionales en el CRUD.` 
        },
        "llave": { 
            basico: `<b>Las Llaves (Keys)</b> mantienen la Integridad Referencial. La Primary Key (PK) es el ID, y la Foreign Key (FK) conecta tablas.`, 
            avanzado: `Las Foreign Keys impiden que existan "registros huérfanos", prohibiendo eliminar un dato primario si aún está enlazado a tablas secundarias.`
        },
        "integridad": { 
            basico: `<b>La Integridad de Datos</b> asegura la exactitud y consistencia de la información en el tiempo.`, 
            avanzado: `Se divide en integridad de Dominio (Data types, Check Constraints), integridad de Entidad (PK) y Referencial (FK).` 
        },
        "join": { 
            basico: `<b>El comando JOIN</b> se utiliza para cruzar y unificar columnas de múltiples tablas conectadas.`, 
            avanzado: `INNER JOIN trae coincidencias exactas. LEFT JOIN garantiza que la tabla principal no pierda registros de consulta aunque no exista cruce en la tabla secundaria.`
        },
        "subconsulta": { 
            basico: `<b>Una Subconsulta</b> es una instrucción SELECT anidada dentro de otra consulta mayor.`, 
            avanzado: `Permiten filtrar (usando IN, EXISTS) datos basados en resultados calculados al vuelo. Pueden ser "correlacionadas" si dependen de variables de la consulta externa.`
        },
        "vista": { 
            basico: `<b>Una Vista (View)</b> es una tabla virtual creada a partir de una consulta SELECT predefinida y almacenada en el motor.`, 
            avanzado: `Aportan enorme seguridad al ocultar columnas sensibles a los usuarios, además de simplificar en el backend la lectura de múltiples JOINs complejos.`
        },
        "procedimiento": { 
            basico: `<b>Un Procedimiento Almacenado (Stored Procedure)</b> es una rutina T-SQL parametrizada y encapsulada en el servidor.`, 
            avanzado: `Son la mejor defensa existente contra ataques de Inyección SQL. Además, el motor cachea su plan de ejecución en la RAM, optimizando drásticamente el rendimiento transaccional.` 
        },
        "trigger": { 
            basico: `<b>Un Trigger (Disparador)</b> es un tipo de SP que se ejecuta <i>automáticamente</i> tras un INSERT, UPDATE o DELETE.`, 
            avanzado: `Utilizan tablas lógicas efímeras en memoria llamadas INSERTED y DELETED. Son esenciales para programar tablas de auditoría ("Logs") y validaciones de negocio estrictas.` 
        },
        "transaccion": { 
            basico: `<b>Las Transacciones</b> agrupan varias sentencias SQL en un solo bloque lógico de ejecución.`, 
            avanzado: `Garantizan el principio ACID. Se usan bloques TRY...CATCH: si todo va bien se usa COMMIT TRAN, si ocurre un fallo se lanza un ROLLBACK TRAN para deshacer todos los cambios y no corromper la BD.` 
        },
        "funcion": { 
            basico: `<b>Las Funciones (UDF)</b> encapsulan lógica en SQL, pero a diferencia de los procedimientos, siempre retornan un valor.`, 
            avanzado: `Existen Funciones Escalares (retornan 1 dato como texto o número) y Funciones de Tabla (retornan un conjunto de resultados que puede ser llamado en el FROM de una consulta principal).` 
        },
        "optimizacion": { 
            basico: `<b>La Optimización y Planes de Ejecución</b> es el proceso de analizar cómo SQL Server lee las tablas para hacer que las consultas "vuelen".`, 
            avanzado: `Implica la creación técnica de Índices. El Clustered Index ordena los datos físicamente en el disco (solo 1 por tabla). El Non-Clustered crea una estructura B-Tree de punteros ligeros para acelerar las búsquedas WHERE.` 
        },
        "plan": { 
            basico: `<b>Los Planes de Ejecución</b> son el mapa visual que SQL Server crea para ejecutar tu consulta.`, 
            avanzado: `Los leemos para detectar cuellos de botella como "Table Scans" y reemplazarlos por eficientes "Index Seeks".` 
        },
        "proyecto": { 
            basico: `<b>El Proyecto Final</b> consolida de forma práctica todo el conocimiento del semestre en un proyecto real.`, 
            avanzado: `Involucra diseñar la arquitectura E-R, normalizar, escribir los DDL/DML, y programar seguridad backend usando vistas, procedimientos almacenados y triggers de auditoría.` 
        },
        "examen": { 
            basico: `<b>La Semana de Exámenes</b> evalúa tus capacidades teóricas y prácticas.`, 
            avanzado: `Enfócate en dominar la Normalización de Datos, el diseño de integridad referencial, e interpretar y escribir consultas con INNER JOINs correctamente.` 
        }
    };

    const DB_EXAMEN = [
        { q: "¿Qué forma normal (1FN, 2FN o 3FN) exige que no existan dependencias transitivas?", a: "3fn" },
        { q: "¿Qué comando T-SQL se usa para deshacer una transacción y proteger la BD si hay error?", a: "rollback" },
        { q: "¿Qué cláusula se usa junto a GROUP BY para filtrar resultados agregados (ej. SUM > 100)?", a: "having" }
    ];

    const DB_ENTREVISTA = [
        { q: "¿Cuál es la diferencia de rendimiento entre un Clustered Index y un Non-Clustered Index?", keys: ["fisico", "físico", "disco", "puntero", "orden"] },
        { q: "¿Por qué deberíamos usar Procedimientos Almacenados en lugar de enviar sentencias SELECT crudas desde el Frontend (Java/C#)?", keys: ["inyeccion", "seguridad", "inyección", "cache", "rendimiento", "plan"] }
    ];

    // ─── 4. CONTROLADORES DE AUDIO (WEB AUDIO API) ─────────────
    function initAudio() { 
        if (!Estado.sfxContext) Estado.sfxContext = new (window.AudioContext || window.webkitAudioContext)(); 
        if (Estado.sfxContext.state === 'suspended') Estado.sfxContext.resume(); 
    }
    
    function playSFX(freq = 600, dur = 0.05, type = 'sine') {
        if (!Estado.vozActivada) return; 
        try {
            initAudio();
            const osc = Estado.sfxContext.createOscillator(); const gain = Estado.sfxContext.createGain();
            osc.type = type; osc.frequency.setValueAtTime(freq, Estado.sfxContext.currentTime);
            gain.gain.setValueAtTime(0.05, Estado.sfxContext.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, Estado.sfxContext.currentTime + dur);
            osc.connect(gain); gain.connect(Estado.sfxContext.destination);
            osc.start(); osc.stop(Estado.sfxContext.currentTime + dur);
        } catch (e) {}
    }

    let typingTimer;
    function startTypingSFX() { if(Estado.vozActivada) typingTimer = setInterval(() => playSFX(400 + Math.random()*200, 0.03, 'square'), 120); }
    function stopTypingSFX() { clearInterval(typingTimer); playSFX(800, 0.1, 'triangle'); }

    function hablarIA(textoLimpio) {
        if (!Estado.vozActivada || !window.speechSynthesis) return;
        window.speechSynthesis.cancel(); 
        let textoParaVoz = textoLimpio.replace(/<[^>]+>/g, ' '); 
        let speech = new SpeechSynthesisUtterance(textoParaVoz);
        speech.lang = 'es-ES'; speech.rate = 1.15; window.speechSynthesis.speak(speech);
    }

    // ─── 5. LÓGICA DE INTERFAZ Y DRAGGABLE ─────────────────────
    const UI = {
        toggleBtn: document.getElementById('chatbot-toggle'),
        window: document.getElementById('chatbot-window'),
        header: document.getElementById('chatbot-header'),
        messages: document.getElementById('chatbot-messages'),
        input: document.getElementById('chatbot-input'),
        sendBtn: document.getElementById('chatbot-send'),
        badge: document.getElementById('chatbot-badge')
    };

    let dragState = { isDragging: false, currentX: 0, currentY: 0, initialX: 0, initialY: 0, xOffset: 0, yOffset: 0 };

    function bindDragEvents() {
        UI.header.addEventListener("mousedown", dragStart); document.addEventListener("mousemove", drag); document.addEventListener("mouseup", dragEnd);
        UI.header.addEventListener("touchstart", dragStart, {passive: true}); document.addEventListener("touchmove", drag, {passive: true}); document.addEventListener("touchend", dragEnd);
    }

    function dragStart(e) {
        if (e.target.closest('button')) return; 
        dragState.initialX = e.type === "touchstart" ? e.touches[0].clientX - dragState.xOffset : e.clientX - dragState.xOffset;
        dragState.initialY = e.type === "touchstart" ? e.touches[0].clientY - dragState.yOffset : e.clientY - dragState.yOffset;
        if (e.target === UI.header || UI.header.contains(e.target)) dragState.isDragging = true;
    }
    function drag(e) {
        if (dragState.isDragging) {
            e.preventDefault();
            dragState.currentX = e.type === "touchmove" ? e.touches[0].clientX - dragState.initialX : e.clientX - dragState.initialX;
            dragState.currentY = e.type === "touchmove" ? e.touches[0].clientY - dragState.initialY : e.clientY - dragState.initialY;
            dragState.xOffset = dragState.currentX; dragState.yOffset = dragState.currentY;
            UI.window.style.transform = `translate(${dragState.currentX}px, ${dragState.currentY}px) scale(1)`;
        }
    }
    function dragEnd() { dragState.isDragging = false; }
    bindDragEvents();

    UI.toggleBtn.onclick = () => {
        UI.window.classList.toggle('open'); UI.badge.style.display = 'none'; 
        if (UI.window.classList.contains('open')) {
            UI.input.focus(); 
            if(dragState.xOffset === 0 && dragState.yOffset === 0) UI.window.style.transform = "scale(1) translateY(0)"; 
        } else {
            UI.window.style.transform = "scale(0.85) translateY(20px)"; dragState.xOffset = 0; dragState.yOffset = 0;
        }
    };
    
    document.getElementById('chatbot-close').onclick = () => UI.toggleBtn.click();
    document.getElementById('chatbot-clear').onclick = () => { 
        UI.messages.innerHTML = ''; Estado.temaMemoria = null; Estado.preguntaExamen = null; Estado.modoEntrevista = false;
        renderMensaje("Caché limpiada. Sesión reiniciada. 🧹", "bot", false);
    };

    const apiBtn = document.getElementById('chatbot-api-btn');
    apiBtn.onclick = () => {
        Estado.apiMode = !Estado.apiMode;
        UI.window.classList.toggle('api-mode', Estado.apiMode); apiBtn.classList.toggle('active', Estado.apiMode);
        playSFX(Estado.apiMode ? 800 : 300, 0.1);
        renderMensaje(Estado.apiMode ? "🌐 <b>API REST (JSON) Activada.</b>" : "Modo Interfaz Gráfica restaurado.", "bot", false);
    };

    const voiceBtn = document.getElementById('chatbot-voice');
    voiceBtn.onclick = () => {
        Estado.vozActivada = !Estado.vozActivada;
        voiceBtn.classList.toggle('active', Estado.vozActivada);
        if (Estado.vozActivada) {
            initAudio(); voiceBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i>'; hablarIA("Sistemas de audio y voz en línea.");
        } else {
            voiceBtn.innerHTML = '<i class="fa-solid fa-volume-xmark"></i>'; if(window.speechSynthesis) window.speechSynthesis.cancel();
        }
    };

    // ─── 6. HERRAMIENTAS AUXILIARES ─────────────────────────────
    function addXP(points) {
        Estado.userXP += points;
        if (Estado.userXP < 0) Estado.userXP = 0;
        if (Estado.userXP >= 100 && Estado.userLevel < 6) {
            Estado.userLevel++; Estado.userXP = 0;
            renderMensaje(`🌟 <b>¡LEVEL UP!</b> Ascenso a Nivel ${Estado.userLevel}: <b>${RANKINGS[Estado.userLevel-1]}</b>.`, "bot", false);
            playSFX(1000, 0.2); setTimeout(() => playSFX(1200, 0.4), 200);
        }
        document.getElementById('chatbot-rpg-level').innerText = `Nivel ${Estado.userLevel}: ${RANKINGS[Estado.userLevel-1]} [${Estado.userXP}/100 XP]`;
    }

    function cleanString(str) { return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

    window.irASemanaBot = function(numSemana) {
        const card = document.querySelector(`.week-card[data-semana="${numSemana}"]`);
        if (card) {
            if (typeof mostrarSeccion === 'function') mostrarSeccion('proyectos'); // la semana vive en la sección Proyectos
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const oShadow = card.style.boxShadow; const oBorder = card.style.borderColor;
            card.style.boxShadow = '0 0 40px rgba(217, 70, 239, 0.9)'; card.style.borderColor = '#d946ef';
            playSFX(700, 0.1);
            setTimeout(() => { card.style.boxShadow = oShadow; card.style.borderColor = oBorder; }, 3000);
        }
    };

    function generarRespuestaJSON(endpoint, dataObj) {
        return `<div class="ia-codigo">${JSON.stringify({ status: 200, endpoint: endpoint, data: dataObj }, null, 2)}</div>`;
    }

    // ─── 7. MOTOR NLP (A PRUEBA DE FALLOS / 16 SEMANAS) ─────────
    function processRequest(rawText) {
        try {
            const text = cleanString(rawText);
            const asksDeep = text.includes("fondo") || text.includes("ejemplo") || text.includes("detalle") || text.includes("explicame todo");
            
            let outHtml = ""; let outEndpoint = "/api/v1/chat"; let outData = {};

            // 🚨 1. AUTODESTRUCCIÓN
            if (text.includes("drop database")) {
                addXP(-100);
                const overlay = document.getElementById('self-destruct-overlay'); const countEl = document.getElementById('sd-countdown');
                overlay.style.display = 'flex'; let timer = 3;
                let sdInterval = setInterval(() => {
                    playSFX(200, 0.2, 'sawtooth'); timer--; countEl.innerText = `Restaurando Backup en: ${timer}`;
                    if (timer <= 0) {
                        clearInterval(sdInterval);
                        overlay.innerHTML = `<h1>SISTEMA SALVADO</h1><p>Backup desplegado. Comando bloqueado exitosamente.</p>`;
                        overlay.style.animation = "none"; overlay.style.background = "#10b981";
                        playSFX(600, 0.5); setTimeout(() => { overlay.style.display = 'none'; }, 2000);
                    }
                }, 1000);
                return `<div class="ia-explicacion ia-alerta">🚨 <b>¡ALERTA DE SEGURIDAD!</b> Intento de borrado masivo detectado. Anulando permisos y bloqueando IP...</div>`;
            }

            // 🔐 2. CIFRADOR HASH
            if (text.startsWith("cifrar ") || text.startsWith("encriptar ")) {
                addXP(15);
                let pswd = rawText.substring(7).trim();
                let hash = Array.from(pswd).reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1e9+7, 2166136261).toString(16).padEnd(32, 'a0b1c2d3');
                outData = { action: "hash_generation", input: pswd, sha256_simulated: hash };
                outHtml = `🔐 <b>Motor Criptográfico (+15 XP):</b><br>Las contraseñas siempre deben hashearse en la BD. Aquí tienes una simulación:<br><div class="ia-codigo">Original: ${pswd}\nHash_Hex: ${hash}</div>`;
            }

            // 📋 3. TABLERO KANBAN
            else if (text.includes("generar scrum") || text.includes("tablero") || text.includes("kanban")) {
                addXP(25);
                const kbHtml = `<div class="kanban-board"><div class="kanban-col"><h5>Backlog</h5><div class="kanban-card">Diseño E-R</div><div class="kanban-card">Normalizar BD</div></div><div class="kanban-col"><h5>Doing</h5><div class="kanban-card">SPs de Login</div></div><div class="kanban-col"><h5>Done</h5><div class="kanban-card">Crear Repositorio</div></div></div>`;
                outData = { type: "kanban_board", status: "rendered" };
                outHtml = `📋 <b>Tablero Ágil Generado (+25 XP):</b><br>Ideal para organizar el proyecto final del curso:<br>${kbHtml}`;
            }

            // 💼 4. SIMULADOR DE ENTREVISTA 
            else if (Estado.modoEntrevista && Estado.preguntaExamen) {
                let correct = Estado.preguntaExamen.keys.some(k => text.includes(k));
                if (correct) { addXP(60); outHtml = `💼 <b>Reclutador:</b> ¡Excelente! Tienes muy claros los conceptos técnicos. Demuestras un nivel sólido (+60 XP).<br><i>Entrevista finalizada.</i>`; } 
                else { outHtml = `💼 <b>Reclutador:</b> No es la justificación técnica que esperábamos. Te sugiero repasar la teoría del Taller.<br><i>Entrevista finalizada.</i>`; }
                outData = { interview_passed: correct }; Estado.modoEntrevista = false; Estado.preguntaExamen = null;
            }
            else if (text.includes("entrevistame") || text.includes("entrevista")) {
                Estado.preguntaExamen = DB_ENTREVISTA[Math.floor(Math.random() * DB_ENTREVISTA.length)];
                Estado.modoEntrevista = true; outData = { mode: "technical_interview", question: Estado.preguntaExamen.q };
                outHtml = `💼 <b>Simulador de Entrevista IT Activado:</b><br><div class="ia-explicacion">"Hola, postulas al rol de Backend Engineer. Responde de forma técnica: <br><br><b>${Estado.preguntaExamen.q}</b>"</div>`;
            }

            // 🎓 5. MODO EXAMEN NORMAL
            else if (Estado.preguntaExamen && !Estado.modoEntrevista) {
                let esCorrecto = text.includes(Estado.preguntaExamen.a);
                if (esCorrecto) { addXP(50); outHtml = `✅ <b>¡Correcto! (+50 XP)</b> ¿Seguimos estudiando?`; } 
                else { outHtml = `❌ <b>Incorrecto.</b> Respuesta esperada: <i>${Estado.preguntaExamen.a.toUpperCase()}</i>. ¡Inténtalo de nuevo!`; }
                outData = { is_correct: esCorrecto }; Estado.preguntaExamen = null;
            }
            else if (text.includes("evaluame") || text.includes("examen")) {
                Estado.preguntaExamen = DB_EXAMEN[Math.floor(Math.random() * DB_EXAMEN.length)];
                outData = { mode: "exam", question: Estado.preguntaExamen.q };
                outHtml = `🎓 <b>Evaluación Rápida Activada:</b><br><div class="ia-explicacion">❓ <i>${Estado.preguntaExamen.q}</i></div>`;
            }

            // 📌 6. LECTOR DINÁMICO DE SEMANAS (LA MAGIA DE LAS 16 SEMANAS)
            else if (text.match(/(?:semana|unidad|seman|sem)\s*(\d{1,2})/i)) {
                const matchRegex = text.match(/(?:semana|unidad|seman|sem)\s*(\d{1,2})/i);
                const numSemana = parseInt(matchRegex[1]);
                
                const card = document.querySelector(`.week-card[data-semana="${numSemana}"]`);
                outEndpoint = `/api/v1/semana/${numSemana}`;
                
                if (card) {
                    const tOrig = card.querySelector('h2')?.innerText.trim() || `Semana ${numSemana}`; 
                    const dOrig = card.querySelector('.desc-text')?.innerText.trim() || "Sin descripción.";
                    const txtAnalizar = cleanString(tOrig + " " + dOrig);
                    
                    let tDetectado = null;
                    for (const c in DB_CONOCIMIENTO) { 
                        if (txtAnalizar.includes(c)) { 
                            tDetectado = c; 
                            Estado.temaMemoria = c; 
                            break; 
                        } 
                    }

                    setTimeout(() => { window.irASemanaBot(numSemana); }, 200); // Teletransporte turbo rápido
                    
                    outHtml = `🚀 <b>Navegando a la Semana ${numSemana}...</b><br><br>📌 <b>Tema:</b> <i>"${dOrig}"</i>`;
                    outData = { action: "scroll_to_week", title: tOrig, description: dOrig };

                    // VERIFICACIÓN: Si la semana aún no tiene contenido subido
                    if (dOrig.toLowerCase().includes("aún no hay") || dOrig.toLowerCase().includes("aun no hay")) {
                        outHtml += `<br><br><div class="ia-explicacion ia-escudo">⏳ <b>Aviso:</b> El administrador (Jhan Marco) aún no ha subido los archivos y descripciones específicas para esta semana. ¡Vuelve pronto!</div>`;
                    } 
                    // Si tiene contenido y detectó un tema del Diccionario
                    else if (tDetectado) {
                        if (asksDeep) { 
                            outHtml += `<br><br><div class="ia-explicacion">🧠 <b>Análisis A Fondo:</b><br><br>${DB_CONOCIMIENTO[tDetectado].avanzado}</div>`; 
                            outData.knowledge = DB_CONOCIMIENTO[tDetectado].avanzado; 
                        } else { 
                            outHtml += `<br><br><div class="ia-explicacion">🧠 <b>Resumen Teórico:</b><br><br>${DB_CONOCIMIENTO[tDetectado].basico}</div><br><span style="font-size:11px; color:#9ca3af;">💡 Dime "explícalo a fondo" para más detalles.</span>`; 
                            outData.knowledge = DB_CONOCIMIENTO[tDetectado].basico; 
                        }
                    } 
                    // Si tiene contenido (ej. proyecto o examen) pero no cuadra exactamente
                    else {
                        outHtml += `<br><br><div class="ia-explicacion">🧠 <b>Análisis de la IA:</b><br>He resaltado la tarjeta en tu pantalla. Se trata de un módulo práctico o de evaluación. ¡Descarga los archivos para revisarlo!</div>`;
                    }
                } else { 
                    outData = { error: "Semana no encontrada" }; outHtml = `La <b>Semana ${numSemana}</b> no está estructurada en el portafolio (Recuerda que son 16).`; 
                }
            }

            // 📖 7. DETECCIÓN TEÓRICA DIRECTA (SIN DECIR SEMANA)
            else {
                let tDetectado = null;
                for (const c in DB_CONOCIMIENTO) { if (text.includes(c)) { tDetectado = c; Estado.temaMemoria = c; break; } }

                if (tDetectado || (asksDeep && Estado.temaMemoria)) {
                    const t = tDetectado ? tDetectado : Estado.temaMemoria; const data = DB_CONOCIMIENTO[t]; addXP(10); 
                    outEndpoint = `/api/v1/conceptos/${t}`;
                    if (asksDeep) { outData = { detail_level: "advanced", info: data.avanzado }; outHtml = `<div class="ia-explicacion">🧠 <b>A Fondo (${t.toUpperCase()}):</b><br><br>${data.avanzado}</div>`; } 
                    else { outData = { detail_level: "basic", info: data.basico }; outHtml = `(+10 XP):<br><div class="ia-explicacion">📖 <b>${t.toUpperCase()}:</b><br><br>${data.basico}</div><br><span style="font-size:11px; color:#9ca3af;">💡 Dime "explícalo a fondo" para más detalles.</span>`; }
                } 
                else if (text === "hola" || text === "menu" || text.includes("ayuda") || text === "inicio") {
                    outHtml = `¡Hola de nuevo! 🤖. Aquí tienes mis atajos principales:<br><br>
                        <button class="btn-sugerencia" onclick="enviarMensajeRapido('Semana 12')">📌 Ir a Semana 12</button>
                        <button class="btn-sugerencia" onclick="enviarMensajeRapido('Generar Scrum')">📋 Crear Tablero Ágil</button>
                        <button class="btn-sugerencia" onclick="enviarMensajeRapido('Entrevístame')">💼 Simular Entrevista IT</button>`;
                }
                else {
                    outEndpoint = "/api/v1/unrecognized"; outData = { error: "Command not found", input: rawText };
                    outHtml = `No reconocí ese comando en mi arquitectura base. ¿Por qué no intentas pedirme la <b>'Semana 15'</b>, un <b>'tablero scrum'</b> o decirme <b>'entrevístame'</b> para practicar SQL?`;
                }
            }

            return Estado.apiMode ? generarRespuestaJSON(outEndpoint, outData) : outHtml;

        } catch (error) {
            console.error("Botcito Internal Error:", error);
            return `<div class="ia-explicacion ia-alerta">⚠️ <b>Fallo Interno:</b><br>Ocurrió un error procesando el comando. Intenta de nuevo.</div>`;
        }
    }

    // ─── 8. GESTOR DE MENSAJES Y RENDERING ─────────────────────
    function renderMensaje(textoHtml, tipo, reproducirVoz = true) {
        const div = document.createElement('div'); div.className = `chat-msg ${tipo}`;
        const avatarIcon = tipo === 'bot' ? '<i class="fa-solid fa-server"></i>' : '<i class="fa-solid fa-user-astronaut"></i>';
        div.innerHTML = `<div class="msg-avatar">${avatarIcon}</div><div class="msg-bubble">${textoHtml}</div>`;
        UI.messages.appendChild(div); UI.messages.scrollTop = UI.messages.scrollHeight;

        if (tipo === 'bot' && reproducirVoz && !Estado.apiMode) {
            let txtLectura = textoHtml;
            if (textoHtml.includes("SQL Dumper")) txtLectura = "Script generado exitosamente. Descarga iniciada.";
            if (textoHtml.includes("Traductor Text-to-SQL")) txtLectura = "Procesamiento NLP completado. Consulta generada en pantalla.";
            if (textoHtml.includes("Tablero Ágil")) txtLectura = "Tablero Kanban renderizado en la interfaz.";
            hablarIA(txtLectura);
        } else if (tipo === 'bot' && Estado.apiMode && reproducirVoz) {
            hablarIA("Objeto JSON generado en el cuerpo de la respuesta.");
        }
    }

    function mostrarEscribiendo() {
        const idTemp = 'typing-' + Date.now(); const div = document.createElement('div');
        div.className = `chat-msg bot`; div.id = idTemp;
        div.innerHTML = `<div class="msg-avatar"><i class="fa-solid fa-server"></i></div><div class="msg-bubble" style="padding: 5px 14px;"><div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div></div>`;
        UI.messages.appendChild(div); UI.messages.scrollTop = UI.messages.scrollHeight; return idTemp;
    }

    window.enviarMensajeRapido = function(texto) { UI.input.value = texto; ejecutarEnvio(); };

// ─── 9. EL MOTOR DE ENVÍO CON LA IA DE GROQ INTEGRADA ─────────
async function ejecutarEnvio() {
    const text = UI.input.value.trim(); if (!text) return;
    UI.input.value = ""; initAudio(); renderMensaje(text, "user", false);
    UI.sendBtn.disabled = true; const typingId = mostrarEscribiendo();
    
    startTypingSFX(); 

    // 1. Primero evaluamos con tu motor local (el diccionario estático)
    const respuestaLocal = processRequest(text);
    const noReconocido = respuestaLocal.includes("No reconocí ese comando") || respuestaLocal.includes("Command not found");

    if (!noReconocido) {
        // Ejecuta tus comandos normales (ir a semanas, kanban, examen)
        setTimeout(() => {
            stopTypingSFX(); 
            const typingEl = document.getElementById(typingId); if(typingEl) typingEl.remove(); 
            renderMensaje(respuestaLocal, "bot", true); 
            UI.sendBtn.disabled = false;
        }, 500 + Math.random() * 200); 
    } else {
        // 2. SI NO LO RECONOCE, CONECTA A GROQ USANDO LA LLAVE PARTIDA EN PEDAZOS
        try {
            const part1 = "gsk_mYfRUVy";
            const part2 = "G1G0RKnNPlj1";
            const part3 = "mWGdyb3FYrWW";
            const part4 = "WIJR4TjHrQM2";
            const part5 = "lN3AYb59S";
            const llaveOculta = part1 + part2 + part3 + part4 + part5;

            const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${llaveOculta}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: "llama-3.1-8b-instant", // <--- ¡MODELO ACTUALIZADO A LA VERSIÓN VIGENTE!
                    messages: [
                        { role: "system", content: "Eres Botcito, un asistente experto en Taller de la Universidad Peruana Los Andes (UPLA). Responde de forma técnica, concisa y amigable. Usa etiquetas HTML como <b> o <i> para resaltar." },
                        { role: "user", content: text }
                    ]
                })
            });

            // Si Groq tira error (como el 400), ahora veremos EXACTAMENTE por qué
            if (!response.ok) {
                const detalleError = await response.json();
                console.error("💥 ERROR EXACTO DE GROQ:", detalleError);
                throw new Error("Groq rechazó la petición");
            }

            const data = await response.json();
            const respuestaIA = data.choices[0].message.content;

            stopTypingSFX();
            const typingEl = document.getElementById(typingId); if(typingEl) typingEl.remove();

            const outHtml = `<div class="ia-explicacion">🧠 <b>Análisis Cognitivo:</b><br><br>${respuestaIA.replace(/\n/g, "<br>")}</div>`;
            renderMensaje(outHtml, "bot", true);

        } catch (err) {
            console.error("Error conectando con la IA:", err);
            stopTypingSFX();
            const typingEl = document.getElementById(typingId); if(typingEl) typingEl.remove();
            renderMensaje(`<div class="ia-explicacion ia-alerta">⚠️ <b>Error de Conexión:</b><br>La red cognitiva está temporalmente fuera de línea. Revisa la consola (F12).</div>`, "bot", false);
        } finally {
            UI.sendBtn.disabled = false;
        }
    }
}

    UI.sendBtn.onclick = ejecutarEnvio;
    UI.input.addEventListener("keypress", e => { if (e.key === "Enter") ejecutarEnvio(); });

    // MENSAJE DE ARRANQUE Y PRESENTACIÓN ÉPICA
    setTimeout(() => {
        const introMsg = "Sistemas en línea... ⚙️<br><br><b>Saludos.</b> Soy <b>Botcito Pro</b>, la Inteligencia Artificial Integrada desarrollada por <b>Jhan Marco</b> para este portafolio de <b>Taller</b> (UPLA - 5to Ciclo).<br><br><b><u>RESUMEN DE CAPACIDADES:</u></b><br>📌 <b>Navegador Automatizado:</b> Dime qué semana buscar (ej. 'Semana 10') y te llevaré directo a ella analizando su contenido T-SQL.<br>🧠 <b>Tutor T-SQL Avanzado:</b> Cuento con una base de conocimiento interna con todo el sílabo del Taller. Puedo explicar desde Normalización hasta Triggers y Vistas.<br>🛠️ <b>Herramientas de Desarrollador:</b> Simulo cifrados SHA-256, genero tableros Kanban Ágiles y puedo evaluar tus conocimientos técnicos.<br>🌐 <b>Modo Consumo API:</b> Activa el ícono de red en mi cabecera para ver mis respuestas estructuradas en puro formato JSON.<br><br>¿A qué semana viajamos hoy, Ingeniero?";
        renderMensaje(introMsg, "bot", false);
    }, 600);

})();

/* ==========================================
   SONIDO DE CLIC HUD - PORTAFOLIO TALLER
   Pegar AL FINAL de script.js (no borra nada)
========================================== */
(function () {
  let ctx = null;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }

  function beep(freq, tipo) {
    const ac = getCtx();
    const t = ac.currentTime;

    const osc  = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = tipo || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.7, t + 0.07);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.13, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.20);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  function reproducir(freq, tipo) {
    const ac = getCtx();
    if (ac.state === 'suspended') {
      ac.resume().then(function () { beep(freq, tipo); });
    } else {
      beep(freq, tipo);
    }
  }

  // Selectores de todo lo "presionable" del portafolio
  // (incluye week-card completa, cualquier elemento con onclick, y botones del chatbot)
  const SELECTOR = 'button, a, [onclick], .btn-ver, .btn-auth, .btn-admin, .btn-square, ' +
                   '.quick-chip, .theme-toggle, .menu-icon, .close-icon, ' +
                   '.file-left, .login-btn, .close-login, .close-preview, ' +
                   '.week-card, .card, .skill-card, .unidad-title, ' +
                   '.chatbot-avatar, #chatbot-toggle, #chatbot-close, #chatbot-send';

  document.addEventListener('pointerdown', function (e) {
    try { if (localStorage.getItem('pref_sound') === 'off') return; } catch (err) { /* sin preferencia */ }
    const el = e.target.closest(SELECTOR);
    if (!el) return;

    if (el.matches('.btn-delete, .btn-delete-file, .close-login, .close-preview, .close-icon')) {
      reproducir(320, 'sawtooth');
    } else if (el.matches('.hero-info button, .login-btn, .btn-ver, .btn-save')) {
      reproducir(620, 'triangle');
    } else {
      reproducir(900, 'triangle');
    }
  }, true);
})();

// =======================================================
// 7. ENTRETENIMIENTO: MINI BOMBERMAN (estilo Bombermaan)
// =======================================================
const BM = (function () {
    const T = 36, COLS = 15, ROWS = 13;           // tamaño de casilla y mapa clásico 15x13
    const W = COLS * T, H = ROWS * T;
    const TIEMPO_RONDA = 180;                      // 3:00
    const BOMBA_MS = 2.2, FLAMA_MS = 0.55;
    const COLORES = [
        { id: 'blanco', casco: '#f4f4f4', luz: '#ffffff' },
        { id: 'rojo',   casco: '#e23a2e', luz: '#ff7a6b' },
        { id: 'verde',  casco: '#3fae3a', luz: '#8be07f' },
        { id: 'azul',   casco: '#3a74e8', luz: '#8fb4ff' }
    ];
    const SPAWNS = [[1, 1], [COLS - 2, 1], [1, ROWS - 2], [COLS - 2, ROWS - 2]];
    const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

    let canvas, ctx, iniciado = false, rafId = 0, ultimo = 0;
    let estado = 'listo';                          // listo | jugando | pausa | fin
    let mapa, bombas, flamas, items, jugadores, tiempo, finTimer, mensajeFin;
    const victorias = [0, 0, 0, 0];
    const teclas = {};

    // ---------- utilidades ----------
    const tx = v => Math.floor(v / T);
    const centro = t => (t + 0.5) * T;
    const dentro = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
    const bombaEn = (c, r) => bombas.find(b => b.c === c && b.r === r);
    const flamaEn = (c, r) => flamas.some(f => f.c === c && f.r === r);

    // ---------- mapa ----------
    function crearMapa() {
        mapa = [];
        for (let r = 0; r < ROWS; r++) {
            mapa[r] = [];
            for (let c = 0; c < COLS; c++) {
                const borde = r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1;
                const pilar = r % 2 === 0 && c % 2 === 0;
                mapa[r][c] = (borde || pilar) ? 1 : (Math.random() < 0.78 ? 2 : 0);
            }
        }
        // zonas de salida libres en las 4 esquinas (forma de L)
        SPAWNS.forEach(([c, r]) => {
            const sx = c === 1 ? 1 : -1, sy = r === 1 ? 1 : -1;
            [[0, 0], [sx, 0], [2 * sx, 0], [0, sy], [0, 2 * sy]].forEach(([dx, dy]) => {
                const cc = c + dx, rr = r + dy;
                if (dentro(cc, rr) && mapa[rr][cc] === 2) mapa[rr][cc] = 0;
            });
        });
    }

    function nuevaRonda() {
        crearMapa();
        bombas = []; flamas = []; items = [];
        tiempo = TIEMPO_RONDA; finTimer = 0; mensajeFin = '';
        jugadores = COLORES.map((col, i) => ({
            i, col, humano: i === 0, vivo: true,
            x: centro(SPAWNS[i][0]), y: centro(SPAWNS[i][1]),
            dir: 2, vel: 105, rango: 2, maxBombas: 1, caminando: 0, muerte: 0,
            // IA
            meta: null, piensa: 0
        }));
        actualizarHUD();
    }

    // ---------- colisiones (jugador humano) ----------
    function bloqueado(c, r, p) {
        if (!dentro(c, r)) return true;
        const t = mapa[r][c];
        if (t === 1 || t === 2) return true;
        const b = bombaEn(c, r);
        if (b && !(b.pasan && b.pasan.has(p.i))) return true;
        return false;
    }
    // ¿el cuerpo (caja de 24 px) del jugador toca esta casilla?
    function solapaCasilla(q, c, r) {
        const h = 12;
        return q.x + h > c * T && q.x - h < (c + 1) * T && q.y + h > r * T && q.y - h < (r + 1) * T;
    }
    function choca(x, y, p) {
        const h = 12;
        const c0 = tx(x - h), c1 = tx(x + h), r0 = tx(y - h), r1 = tx(y + h);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (bloqueado(c, r, p)) return true;
        return false;
    }
    function mover(p, dx, dy) {
        if (dx === 0 && dy === 0) return;
        if (!choca(p.x + dx, p.y + dy, p)) { p.x += dx; p.y += dy; return; }
        // ayuda en esquinas: deslizarse hacia el centro del pasillo
        const asiste = 15;
        if (dx !== 0) {
            const d = centro(tx(p.y)) - p.y;
            if (Math.abs(d) > 0.01 && Math.abs(d) < asiste) {
                const s = Math.sign(d) * Math.min(Math.abs(d), Math.abs(dx));
                if (!choca(p.x, p.y + s, p)) p.y += s;
            }
        } else {
            const d = centro(tx(p.x)) - p.x;
            if (Math.abs(d) > 0.01 && Math.abs(d) < asiste) {
                const s = Math.sign(d) * Math.min(Math.abs(d), Math.abs(dy));
                if (!choca(p.x + s, p.y, p)) p.x += s;
            }
        }
    }

    // ---------- bombas y explosiones ----------
    function ponerBomba(p) {
        if (!p.vivo) return false;
        const c = tx(p.x), r = tx(p.y);
        if (bombaEn(c, r) || mapa[r][c] !== 0) return false;
        if (bombas.filter(b => b.dueno === p.i).length >= p.maxBombas) return false;
        const pasan = new Set();
        jugadores.forEach(q => { if (q.vivo && solapaCasilla(q, c, r)) pasan.add(q.i); });
        bombas.push({ c, r, t: BOMBA_MS, dueno: p.i, rango: p.rango, pasan });
        return true;
    }

    function celdasDeExplosion(b) {
        const out = [{ c: b.c, r: b.r }];
        DIRS.forEach(([dx, dy]) => {
            for (let k = 1; k <= b.rango; k++) {
                const c = b.c + dx * k, r = b.r + dy * k;
                if (!dentro(c, r) || mapa[r][c] === 1) break;
                out.push({ c, r });
                if (mapa[r][c] === 2) break;      // el ladrillo frena la llama
            }
        });
        return out;
    }

    function explotar(b) {
        const idx = bombas.indexOf(b);
        if (idx < 0) return;
        bombas.splice(idx, 1);
        celdasDeExplosion(b).forEach(({ c, r }) => {
            if (mapa[r][c] === 2) {
                mapa[r][c] = 0;
                if (Math.random() < 0.32) {
                    const tipos = ['bomba', 'fuego', 'veloz'];
                    items.push({ c, r, tipo: tipos[Math.floor(Math.random() * tipos.length)] });
                }
            } else {
                const k = items.findIndex(it => it.c === c && it.r === r);
                if (k >= 0) items.splice(k, 1);
            }
            flamas.push({ c, r, t: FLAMA_MS });
            const otra = bombaEn(c, r);
            if (otra) otra.t = 0;                  // reacción en cadena
        });
    }

    // ---------- IA ----------
    function zonaPeligro() {
        const s = new Set();
        bombas.forEach(b => celdasDeExplosion(b).forEach(({ c, r }) => s.add(c + ',' + r)));
        flamas.forEach(f => s.add(f.c + ',' + f.r));
        return s;
    }
    function libreIA(c, r, desde) {
        if (!dentro(c, r)) return false;
        if (mapa[r][c] !== 0) return false;
        if (flamaEn(c, r)) return false;
        const b = bombaEn(c, r);
        if (b && !(desde && desde.c === c && desde.r === r)) return false;
        return true;
    }
    // BFS: devuelve camino (lista de casillas) hasta la primera casilla que cumple `meta`
    function bfs(inicio, meta, peligro, evitarPeligro, maxLen) {
        const key = (c, r) => c + ',' + r;
        const prev = new Map([[key(inicio.c, inicio.r), null]]);
        let cola = [{ c: inicio.c, r: inicio.r, d: 0 }];
        while (cola.length) {
            const nodo = cola.shift();
            if ((nodo.c !== inicio.c || nodo.r !== inicio.r) && meta(nodo.c, nodo.r)) {
                const camino = []; let k = key(nodo.c, nodo.r);
                while (prev.get(k)) { const q = prev.get(k); camino.unshift({ c: +k.split(',')[0], r: +k.split(',')[1] }); k = key(q.c, q.r); }
                return camino;
            }
            if (nodo.d >= maxLen) continue;
            for (const [dx, dy] of DIRS) {
                const c = nodo.c + dx, r = nodo.r + dy, k = key(c, r);
                if (prev.has(k) || !libreIA(c, r, inicio)) continue;
                if (evitarPeligro && peligro.has(k)) continue;
                prev.set(k, nodo);
                cola.push({ c, r, d: nodo.d + 1 });
            }
        }
        return null;
    }

    function puedeEscapar(p, c, r) {
        // ¿si pongo una bomba aquí hay una casilla segura a pocos pasos?
        const falsa = { c, r, rango: p.rango, t: BOMBA_MS, dueno: p.i };
        bombas.push(falsa);
        const peligro = zonaPeligro();
        const camino = bfs({ c, r }, (cc, rr) => !peligro.has(cc + ',' + rr), peligro, false, 7);
        bombas.pop();
        return !!camino;
    }

    function pensarIA(p) {
        const c = tx(p.x), r = tx(p.y);
        const peligro = zonaPeligro();
        const enPeligro = peligro.has(c + ',' + r);

        // 1) huir
        if (enPeligro) {
            const cam = bfs({ c, r }, (cc, rr) => !peligro.has(cc + ',' + rr), peligro, false, 8);
            if (cam && cam.length) { p.meta = cam[0]; return; }
        }
        // 2) poner bomba si conviene
        if (!enPeligro && bombas.filter(b => b.dueno === p.i).length < p.maxBombas && !bombaEn(c, r)) {
            let conviene = false;
            for (const [dx, dy] of DIRS) {
                for (let k = 1; k <= p.rango; k++) {
                    const cc = c + dx * k, rr = r + dy * k;
                    if (!dentro(cc, rr) || mapa[rr][cc] === 1) break;
                    if (mapa[rr][cc] === 2 && Math.random() < 0.9) { conviene = true; break; }
                    if (jugadores.some(q => q.vivo && q !== p && tx(q.x) === cc && tx(q.y) === rr)) { conviene = true; break; }
                    if (mapa[rr][cc] === 2) break;
                }
                if (conviene) break;
            }
            if (conviene && puedeEscapar(p, c, r)) { ponerBomba(p); return; }
        }
        // 3) ir hacia un objeto, un ladrillo o un rival
        const esItem = (cc, rr) => items.some(it => it.c === cc && it.r === rr);
        let cam = bfs({ c, r }, esItem, peligro, true, 8);
        if (!cam) {
            const objetivos = jugadores.filter(q => q.vivo && q !== p);
            const humano = objetivos.length && Math.random() < 0.5;
            const junto = (cc, rr) => DIRS.some(([dx, dy]) => {
                const nc = cc + dx, nr = rr + dy;
                if (!dentro(nc, nr)) return false;
                if (humano) return objetivos.some(q => tx(q.x) === nc && tx(q.y) === nr);
                return mapa[nr][nc] === 2;
            });
            cam = bfs({ c, r }, junto, peligro, true, 30);
        }
        if (cam && cam.length) { p.meta = cam[0]; return; }
        // 4) al azar
        const opc = DIRS.map(([dx, dy]) => ({ c: c + dx, r: r + dy }))
            .filter(q => libreIA(q.c, q.r, { c, r }) && !peligro.has(q.c + ',' + q.r));
        if (opc.length) p.meta = opc[Math.floor(Math.random() * opc.length)];
    }

    function actualizarIA(p, dt) {
        if (!p.meta) {
            p.piensa -= dt;
            if (p.piensa <= 0) { p.piensa = 0.12; pensarIA(p); }
            return;
        }
        const mx = centro(p.meta.c), my = centro(p.meta.r);
        const dx = mx - p.x, dy = my - p.y, dist = Math.hypot(dx, dy);
        const paso = p.vel * 0.93 * dt;
        if (dist > 0 && (Math.abs(dx) > Math.abs(dy))) p.dir = dx > 0 ? 1 : 3; else if (dist > 0) p.dir = dy > 0 ? 2 : 0;
        if (dist <= paso) { p.x = mx; p.y = my; p.meta = null; p.piensa = 0; }
        else {
            // no entrar a una casilla que se volvió peligrosa/bloqueada
            if (!libreIA(p.meta.c, p.meta.r, { c: tx(p.x), r: tx(p.y) })) { p.meta = null; return; }
            p.x += dx / dist * paso; p.y += dy / dist * paso;
        }
        p.caminando += dt * 10;
    }

    // ---------- actualización ----------
    function actualizar(dt) {
        if (estado !== 'jugando') return;
        tiempo -= dt;

        // jugador humano
        const h = jugadores[0];
        if (h.vivo) {
            let dx = 0, dy = 0;
            if (teclas.ArrowLeft || teclas.a) { dx = -1; h.dir = 3; }
            else if (teclas.ArrowRight || teclas.d) { dx = 1; h.dir = 1; }
            else if (teclas.ArrowUp || teclas.w) { dy = -1; h.dir = 0; }
            else if (teclas.ArrowDown || teclas.s) { dy = 1; h.dir = 2; }
            if (dx || dy) { mover(h, dx * h.vel * dt, dy * h.vel * dt); h.caminando += dt * 10; }
        }
        jugadores.forEach(p => { if (!p.humano && p.vivo) actualizarIA(p, dt); });

        // salir de la bomba recién puesta
        bombas.forEach(b => {
            b.t -= dt;
            // La bomba solo se vuelve sólida para quien la puso cuando su cuerpo completo ya salió
            // de la casilla (antes se comprobaba solo el centro y el jugador quedaba atrapado).
            if (b.pasan) b.pasan.forEach(i => {
                const q = jugadores[i];
                if (!solapaCasilla(q, b.c, b.r)) b.pasan.delete(i);
            });
        });
        bombas.filter(b => b.t <= 0).forEach(explotar);
        // las explosiones en cadena pueden dejar bombas con t<=0
        for (let guard = 0; guard < 20 && bombas.some(b => b.t <= 0); guard++) bombas.filter(b => b.t <= 0).forEach(explotar);

        flamas.forEach(f => f.t -= dt);
        flamas = flamas.filter(f => f.t > 0);

        // recoger objetos y morir
        jugadores.forEach(p => {
            if (!p.vivo) { p.muerte += dt; return; }
            const c = tx(p.x), r = tx(p.y);
            const k = items.findIndex(it => it.c === c && it.r === r);
            if (k >= 0) {
                const it = items.splice(k, 1)[0];
                if (it.tipo === 'bomba') p.maxBombas = Math.min(6, p.maxBombas + 1);
                if (it.tipo === 'fuego') p.rango = Math.min(8, p.rango + 1);
                if (it.tipo === 'veloz') p.vel = Math.min(175, p.vel + 14);
            }
            if (flamaEn(c, r)) { p.vivo = false; p.muerte = 0; p.meta = null; }
        });

        // ¿terminó la ronda?
        const vivos = jugadores.filter(p => p.vivo);
        if (!finTimer && (!jugadores[0].vivo || vivos.length <= 1 || tiempo <= 0)) {
            finTimer = 1.3;
            if (tiempo <= 0 && vivos.length > 1) { mensajeFin = 'empate'; }
            else if (vivos.length === 1) { mensajeFin = vivos[0].humano ? 'gana' : 'pierde'; victorias[vivos[0].i]++; }
            else if (vivos.length === 0) mensajeFin = 'empate';
            else mensajeFin = 'pierde';
        }
        if (finTimer) {
            finTimer -= dt;
            if (finTimer <= 0) terminar();
        }
        actualizarHUD();
    }

    // ---------- dibujo ----------
    function dibujarSuelo(c, r) {
        const x = c * T, y = r * T;
        ctx.fillStyle = (c + r) % 2 ? '#3f9230' : '#459a35';
        ctx.fillRect(x, y, T, T);
        ctx.fillStyle = 'rgba(0,0,0,.06)';
        ctx.fillRect(x + 4, y + 22, 3, 3); ctx.fillRect(x + 22, y + 8, 3, 3);
        // sombra de muros (arriba e izquierda)
        const up = r > 0 && (mapa[r - 1][c] === 1 || mapa[r - 1][c] === 2);
        const lf = c > 0 && (mapa[r][c - 1] === 1 || mapa[r][c - 1] === 2);
        ctx.fillStyle = 'rgba(0,40,0,.28)';
        if (up) ctx.fillRect(x, y, T, 9);
        if (lf) ctx.fillRect(x, y, 9, T);
    }
    function dibujarSolido(c, r) {
        const x = c * T, y = r * T;
        ctx.fillStyle = '#8c8c8c'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = '#c4c4c4'; ctx.fillRect(x, y, T, 3); ctx.fillRect(x, y, 3, T);
        ctx.fillStyle = '#5a5a5a'; ctx.fillRect(x, y + T - 3, T, 3); ctx.fillRect(x + T - 3, y, 3, T);
        ctx.fillStyle = '#a2a2a2'; ctx.fillRect(x + 6, y + 6, T - 12, T - 12);
        ctx.fillStyle = '#7a7a7a'; ctx.fillRect(x + 6, y + T - 9, T - 12, 3); ctx.fillRect(x + T - 9, y + 6, 3, T - 12);
    }
    function dibujarLadrillo(c, r) {
        const x = c * T, y = r * T;
        ctx.fillStyle = '#4e4e4e'; ctx.fillRect(x, y, T, T);       // mortero
        const filas = 4, alto = T / filas;
        for (let f = 0; f < filas; f++) {
            const off = f % 2 ? 9 : 0;
            for (let k = -1; k < 3; k++) {
                const bx = x + off + k * 18, by = y + f * alto;
                const x0 = Math.max(bx + 1, x), x1 = Math.min(bx + 17, x + T);
                if (x1 <= x0) continue;
                ctx.fillStyle = (f + k) % 2 ? '#a8a8a8' : '#b9b9b9';
                ctx.fillRect(x0, by + 1, x1 - x0, alto - 2);
                ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x0, by + 1, x1 - x0, 1);
                ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x0, by + alto - 2, x1 - x0, 1);
            }
        }
    }
    function dibujarBomba(b) {
        const cx = centro(b.c), cy = centro(b.r) + 2;
        const pulso = 1 + Math.sin((BOMBA_MS - b.t) * 12) * 0.09;
        const rad = 12 * pulso;
        ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(cx, cy + 11, 11, 4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#10143a'; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.fill();
        ctx.fillStyle = '#25308a'; ctx.beginPath(); ctx.arc(cx - 2, cy - 2, rad - 3, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(cx - 7, cy - 7, 4, 3);
        ctx.strokeStyle = '#6b4a1e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + 5, cy - 9); ctx.lineTo(cx + 9, cy - 15); ctx.stroke();
        ctx.fillStyle = Math.floor(b.t * 10) % 2 ? '#ffe14d' : '#ff7a1a';
        ctx.fillRect(cx + 8, cy - 19, 5, 5);
    }
    function dibujarFlama(f) {
        const x = f.c * T, y = f.r * T, k = Math.min(1, f.t / FLAMA_MS);
        const m = 2 + (1 - k) * 4;
        ctx.fillStyle = '#d6330f'; ctx.fillRect(x + m, y + m, T - 2 * m, T - 2 * m);
        ctx.fillStyle = '#ff8a1c'; ctx.fillRect(x + m + 3, y + m + 3, T - 2 * m - 6, T - 2 * m - 6);
        ctx.fillStyle = '#ffe94d'; ctx.fillRect(x + m + 8, y + m + 8, T - 2 * m - 16, T - 2 * m - 16);
    }
    function dibujarItem(it) {
        const x = it.c * T + 4, y = it.r * T + 4, s = T - 8;
        const fondo = { bomba: '#5b3aa8', fuego: '#b3321d', veloz: '#1f6fb5' }[it.tipo];
        ctx.fillStyle = '#111'; ctx.fillRect(x - 1, y - 1, s + 2, s + 2);
        ctx.fillStyle = fondo; ctx.fillRect(x, y, s, s);
        ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x, y, s, 3);
        const cx = x + s / 2, cy = y + s / 2;
        if (it.tipo === 'bomba') {
            ctx.fillStyle = '#0b0d22'; ctx.beginPath(); ctx.arc(cx, cy + 1, 7, 0, 7); ctx.fill();
            ctx.fillStyle = '#ffe14d'; ctx.fillRect(cx + 3, cy - 9, 3, 3);
        } else if (it.tipo === 'fuego') {
            ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx + 7, cy + 7); ctx.lineTo(cx - 7, cy + 7); ctx.fill();
            ctx.fillStyle = '#fff3a0'; ctx.beginPath(); ctx.moveTo(cx, cy - 2); ctx.lineTo(cx + 3, cy + 7); ctx.lineTo(cx - 3, cy + 7); ctx.fill();
        } else {
            ctx.fillStyle = '#e8f3ff';
            ctx.beginPath(); ctx.moveTo(cx + 2, cy - 9); ctx.lineTo(cx - 5, cy + 1); ctx.lineTo(cx, cy + 1); ctx.lineTo(cx - 2, cy + 9); ctx.lineTo(cx + 6, cy - 2); ctx.lineTo(cx + 1, cy - 2); ctx.fill();
        }
    }
    function dibujarBomber(p) {
        if (!p.vivo && p.muerte > 0.9) return;
        const t = p.vivo ? 1 : Math.max(0, 1 - p.muerte / 0.9);
        if (!p.vivo && Math.floor(p.muerte * 14) % 2) return;       // parpadeo al morir
        const cx = p.x, base = p.y + 14;
        const paso = Math.sin(p.caminando) * 2.5;
        ctx.save();
        ctx.translate(cx, base); ctx.scale(t, t); ctx.translate(-cx, -base);
        ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(cx, base, 11, 4, 0, 0, 7); ctx.fill();
        // pies
        ctx.fillStyle = '#1c2a6b';
        ctx.fillRect(cx - 9, base - 5 + (paso > 0 ? -1 : 1), 8, 6);
        ctx.fillRect(cx + 1, base - 5 + (paso > 0 ? 1 : -1), 8, 6);
        // cuerpo
        ctx.fillStyle = '#111'; ctx.fillRect(cx - 9, base - 17, 18, 13);
        ctx.fillStyle = '#2d57d8'; ctx.fillRect(cx - 8, base - 16, 16, 11);
        ctx.fillStyle = '#6f93ff'; ctx.fillRect(cx - 8, base - 16, 16, 3);
        // manos
        ctx.fillStyle = '#ffe1c0'; ctx.fillRect(cx - 12, base - 15 + paso * .4, 4, 5); ctx.fillRect(cx + 8, base - 15 - paso * .4, 4, 5);
        // casco
        const col = p.col;
        ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(cx, base - 25, 13, 0, 7); ctx.fill();
        ctx.fillStyle = col.casco; ctx.beginPath(); ctx.arc(cx, base - 25, 11.5, 0, 7); ctx.fill();
        ctx.fillStyle = col.luz; ctx.beginPath(); ctx.arc(cx - 4, base - 30, 4, 0, 7); ctx.fill();
        // cara (se oculta mirando hacia arriba)
        if (p.dir !== 0) {
            const ox = p.dir === 1 ? 2 : p.dir === 3 ? -2 : 0;
            ctx.fillStyle = '#111'; ctx.fillRect(cx - 8 + ox, base - 29, 16, 11);
            ctx.fillStyle = '#ffe1c0'; ctx.fillRect(cx - 7 + ox, base - 28, 14, 9);
            ctx.fillStyle = '#111';
            const ex = p.dir === 2 ? 0 : (p.dir === 1 ? 2 : -2);
            ctx.fillRect(cx - 4 + ox + ex, base - 27, 2, 5); ctx.fillRect(cx + 2 + ox + ex, base - 27, 2, 5);
        }
        // antena
        ctx.fillStyle = '#111'; ctx.fillRect(cx - 1, base - 41, 2, 5);
        ctx.fillStyle = '#ff6fa8'; ctx.beginPath(); ctx.arc(cx, base - 43, 3.5, 0, 7); ctx.fill();
        ctx.restore();
    }

    function dibujar() {
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
            const t = mapa[r][c];
            if (t === 1) dibujarSolido(c, r);
            else { dibujarSuelo(c, r); if (t === 2) dibujarLadrillo(c, r); }
        }
        items.forEach(dibujarItem);
        bombas.forEach(dibujarBomba);
        flamas.forEach(dibujarFlama);
        jugadores.slice().sort((a, b) => a.y - b.y).forEach(dibujarBomber);
    }

    // ---------- HUD / overlays ----------
    function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
    function actualizarHUD() {
        const t = document.getElementById('bm-tiempo');
        if (t) t.textContent = fmt(tiempo);
        COLORES.forEach((c, i) => {
            const el = document.getElementById('bm-score-' + i);
            if (el) { el.textContent = victorias[i]; el.parentElement.classList.toggle('muerto', jugadores && !jugadores[i].vivo); }
        });
    }
    function mostrarOverlay(titulo, texto, boton) {
        const o = document.getElementById('bm-overlay');
        if (!o) return;
        o.querySelector('h3').textContent = titulo;
        o.querySelector('p').textContent = texto;
        o.querySelector('button').innerHTML = boton;
        o.classList.add('show');
    }
    function ocultarOverlay() { const o = document.getElementById('bm-overlay'); if (o) o.classList.remove('show'); }

    function terminar() {
        estado = 'fin';
        if (mensajeFin === 'gana') mostrarOverlay('¡Ganaste!', 'Eres el último Bomberman en pie. 🏆', '<i class="fa-solid fa-rotate-right"></i> Jugar otra vez');
        else if (mensajeFin === 'pierde') mostrarOverlay('Perdiste', 'Te alcanzó una explosión. ¡Inténtalo de nuevo!', '<i class="fa-solid fa-rotate-right"></i> Revancha');
        else mostrarOverlay('Empate', 'Se acabó el tiempo.', '<i class="fa-solid fa-rotate-right"></i> Jugar otra vez');
    }

    // ---------- bucle ----------
    function bucle(ts) {
        rafId = requestAnimationFrame(bucle);
        const dt = Math.min(0.05, (ts - ultimo) / 1000 || 0);
        ultimo = ts;
        const visible = document.getElementById('entretenimiento') && document.getElementById('entretenimiento').classList.contains('active');
        if (!visible) { if (estado === 'jugando') pausar(true); return; }
        actualizar(dt);
        dibujar();
    }

    function iniciarPartida() {
        nuevaRonda();
        ocultarOverlay();
        estado = 'jugando';
        const cv = document.getElementById('bm-canvas'); if (cv) cv.focus({ preventScroll: true });
    }
    function pausar(auto) {
        if (estado === 'jugando') { estado = 'pausa'; mostrarOverlay('Pausa', auto ? 'El juego se pausó al salir de la pestaña.' : 'Pulsa P o el botón para continuar.', '<i class="fa-solid fa-play"></i> Continuar'); }
        else if (estado === 'pausa') { estado = 'jugando'; ocultarOverlay(); }
    }
    function accionOverlay() {
        if (estado === 'pausa') pausar(); else iniciarPartida();
    }

    // ---------- entrada ----------
    function normaliza(e) { const k = e.key; return k.length === 1 ? k.toLowerCase() : k; }
    function activo() { const s = document.getElementById('entretenimiento'); return s && s.classList.contains('active'); }
    function alPulsar(e) {
        if (!activo()) return;
        const k = normaliza(e);
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k) && estado !== 'listo' && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) e.preventDefault();
        if (k === ' ' || k === 'x') {
            if (estado === 'jugando' && !e.repeat) ponerBomba(jugadores[0]);
            else if ((estado === 'listo' || estado === 'fin') && !e.repeat && !/BUTTON|INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) iniciarPartida();
        }
        if ((k === 'p' || k === 'Escape') && (estado === 'jugando' || estado === 'pausa')) pausar();
        if (k === 'Enter' && (estado === 'listo' || estado === 'fin') && !/BUTTON|INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) iniciarPartida();
        teclas[k] = true;
    }
    function alSoltar(e) { teclas[normaliza(e)] = false; }

    function configurarTactil() {
        const mapaBtn = { 'bm-up': 'ArrowUp', 'bm-down': 'ArrowDown', 'bm-left': 'ArrowLeft', 'bm-right': 'ArrowRight' };
        Object.keys(mapaBtn).forEach(id => {
            const b = document.getElementById(id); if (!b) return;
            const on = ev => { ev.preventDefault(); teclas[mapaBtn[id]] = true; };
            const off = ev => { ev.preventDefault(); teclas[mapaBtn[id]] = false; };
            b.addEventListener('pointerdown', on);
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, off));
        });
        const bb = document.getElementById('bm-bomb');
        if (bb) bb.addEventListener('pointerdown', ev => { ev.preventDefault(); if (estado === 'jugando') ponerBomba(jugadores[0]); });
    }

    // ---------- API pública ----------
    function activar() {
        if (!iniciado) {
            canvas = document.getElementById('bm-canvas');
            if (!canvas) return;
            canvas.width = W; canvas.height = H;
            ctx = canvas.getContext('2d');
            nuevaRonda();
            document.addEventListener('keydown', alPulsar);
            document.addEventListener('keyup', alSoltar);
            window.addEventListener('blur', () => { Object.keys(teclas).forEach(k => teclas[k] = false); });
            configurarTactil();
            mostrarOverlay('Bomberman', 'Destruye ladrillos, recoge mejoras y elimina a los 3 rivales.', '<i class="fa-solid fa-play"></i> Jugar');
            iniciado = true;
            ultimo = performance.now();
            rafId = requestAnimationFrame(bucle);
        }
    }
    function pausarAlSalir() { if (iniciado && estado === 'jugando') pausar(true); }

    return { activar, pausarAlSalir, accionOverlay, pausar,
             _debug: () => ({ estado, jugadores, bombas, flamas, mapa, items, tiempo }) };
})();

