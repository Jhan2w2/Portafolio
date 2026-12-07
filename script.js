
/* ===================================================
   PARTE NUEVA: subida libre + títulos + slides laterales
=================================================== */

// ---------- 1. TIPO DE ARCHIVO (acepta cualquiera) ----------
function tipoDeArchivo(file) {
    const mime = file.type || '';
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (mime.startsWith('image/') || ['jpg','jpeg','png','gif','webp','bmp','svg','avif','heic','heif','tif','tiff','jfif','ico'].includes(ext)) return 'image';
    if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
    return 'file';
}

function iconoArchivo(tipo) {
    const m = {
        image: "<i class='fa-regular fa-image' style='color:#a855f7;'></i>",
        pdf:   "<i class='fa-solid fa-file-pdf' style='color:#ef4444;'></i>",
        video: "<i class='fa-solid fa-film' style='color:#f59e0b;'></i>",
        audio: "<i class='fa-solid fa-music' style='color:#10b981;'></i>",
        file:  "<i class='fa-solid fa-file' style='color:#38bdf8;'></i>"
    };
    return m[tipo] || m.file;
}

// ---------- 2. VENTANA PARA EL TÍTULO ----------
function pedirTitulo(nombreArchivo, sugerido) {
    return new Promise(resolve => {
        const m = document.createElement('div');
        m.id = 'titulo-modal';
        m.innerHTML = `<div class="titulo-card">
            <h3><i class="fa-solid fa-heading"></i> Título del trabajo</h3>
            <p class="titulo-archivo"></p>
            <input type="text" maxlength="80" placeholder="Escribe el título...">
            <div class="titulo-btns">
                <button class="tb-cancel">Cancelar</button>
                <button class="tb-ok"><i class="fa-solid fa-upload"></i> Subir</button>
            </div></div>`;
        document.body.appendChild(m);
        const input = m.querySelector('input');
        m.querySelector('.titulo-archivo').textContent = nombreArchivo;
        input.value = sugerido;
        requestAnimationFrame(() => { m.classList.add('show'); input.focus(); input.select(); });
        const cerrar = v => { m.classList.remove('show'); setTimeout(() => m.remove(), 250); resolve(v); };
        m.querySelector('.tb-ok').onclick = () => cerrar(input.value.trim() || sugerido);
        m.querySelector('.tb-cancel').onclick = () => cerrar(null);
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') cerrar(input.value.trim() || sugerido);
            if (e.key === 'Escape') cerrar(null);
        });
    });
}

// ---------- 3. SUBIR (SIN accept = cualquier archivo) ----------
async function subirArchivos(btn) {
    const card = btn.closest('.week-card');
    const semana = parseInt(card.getAttribute('data-semana'));
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true; // sin "accept": sin restricciones

    input.onchange = async () => {
        const files = Array.from(input.files);
        if (!files.length) return;
        const original = btn.innerHTML;
        btn.disabled = true;
        let archivos = JSON.parse(card.dataset.archivos || '[]');
        let subidos = 0;

        for (const file of files) {
            const sugerido = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
            const titulo = await pedirTitulo(file.name, sugerido);
            if (titulo === null) continue;

            btn.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Subiendo...";
            const limpio = file.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9.]/g, '_');
            const filePath = `semana_${semana}/${Date.now()}_${limpio}`;
            const { error } = await clienteSupabase.storage.from('portafolio')
                .upload(filePath, file, { contentType: file.type || 'application/octet-stream' });

            if (error) {
                console.error('Error subiendo:', error);
                showToast('Error al subir: ' + error.message, 'error');
                continue;
            }
            const { data } = clienteSupabase.storage.from('portafolio').getPublicUrl(filePath);
            archivos.push({ url: data.publicUrl, type: tipoDeArchivo(file), name: file.name, title: titulo });
            subidos++;
        }

        if (subidos) {
            card.dataset.archivos = JSON.stringify(archivos);
            await guardarRegistroEnSQL(semana, card.querySelector('.desc-text').innerText, JSON.stringify(archivos), 'multiple', 'Varios');
            renderArchivosUI(card, archivos);
            showToast(`${subidos} archivo(s) subido(s) a la Semana ${semana}`, 'success');
        }
        btn.innerHTML = original;
        btn.disabled = false;
    };
    input.click();
}

// Intercepta el botón Subir antiguo (el de accept restringido)
document.addEventListener('click', e => {
    const btn = e.target.closest('.btn-upload');
    if (!btn) return;
    e.stopPropagation(); e.preventDefault();
    subirArchivos(btn);
}, true);

// Ahora sí muestra el error real si falla al guardar
async function guardarRegistroEnSQL(semana, descripcion, url = null, tipo = null, nombreArchivo = null) {
    const { error } = await clienteSupabase.from('proyectos').upsert({
        id: semana, descripcion: descripcion, file_url: url, file_type: tipo, file_name: nombreArchivo
    });
    if (error) { console.error('Error SQL:', error.message); showToast('No se pudo guardar: ' + error.message, 'error'); }
}

// ---------- 4. TÍTULO ARRIBA DE CADA ARCHIVO + MINIATURA ----------
const _renderBase = renderArchivosUI;
renderArchivosUI = function (card, archivos) {
    _renderBase(card, archivos);
    card.querySelectorAll('.files-container > .file-wrapper').forEach((w, i) => {
        const f = archivos[i];
        if (!f) return;
        const item = document.createElement('div');
        item.className = 'file-item';

        const titulo = document.createElement('div');
        titulo.className = 'file-title';
        titulo.textContent = f.title || f.name.replace(/\.[^.]+$/, '');

        const thumb = document.createElement('div');
        thumb.className = 'file-thumb';
        thumb.onclick = () => abrirPreviewModal(f.type, f.url, f.title || f.name);
        if (f.type === 'image') {
            const img = document.createElement('img');
            img.src = f.url; img.alt = titulo.textContent; img.loading = 'lazy';
            thumb.appendChild(img);
        } else {
            thumb.innerHTML = `<div class="thumb-icon">${iconoArchivo(f.type)}<span></span></div>`;
            thumb.querySelector('span').textContent = (f.name.split('.').pop() || '').toUpperCase();
        }
        w.parentNode.insertBefore(item, w);
        item.append(titulo, thumb, w);
        const ic = w.querySelector('.file-left i');
        if (ic) ic.outerHTML = iconoArchivo(f.type);
    });
};

// ---------- 5. VISTA PREVIA PARA CUALQUIER TIPO ----------
function abrirPreviewModal(tipo, url, titulo) {
    const modal = document.getElementById('preview-modal');
    const ext = (url.split('?')[0].split('.').pop() || '').toLowerCase();
    const t = document.getElementById('preview-title');
    t.innerHTML = "<i class='fa-solid fa-file-lines'></i> ";
    t.appendChild(document.createTextNode(titulo || ''));

    let html;
    if (tipo === 'image') html = `<img src="${url}" style="max-width:100%;height:100%;object-fit:contain;border-radius:8px;">`;
    else if (tipo === 'pdf') html = `<iframe src="${url}#toolbar=0&navpanes=0&scrollbar=0" width="100%" height="100%" style="border-radius:8px;"></iframe>`;
    else if (tipo === 'video') html = `<video src="${url}" controls autoplay style="max-width:100%;max-height:100%;"></video>`;
    else if (tipo === 'audio') html = `<audio src="${url}" controls autoplay></audio>`;
    else if (['doc','docx','xls','xlsx','ppt','pptx'].includes(ext)) html = `<iframe src="https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}" width="100%" height="100%" style="border-radius:8px;"></iframe>`;
    else html = `<div class="sin-vista"><i class="fa-solid fa-file-circle-question"></i><p>Este tipo de archivo no tiene vista previa.</p><a href="${url}" target="_blank" rel="noopener">Abrir archivo</a></div>`;

    document.getElementById('preview-container').innerHTML = html;
    modal.style.display = 'flex';
    requestAnimationFrame(() => { modal.style.opacity = '1'; });
}

// ---------- 6. PÁGINA POR LADOS (TIPO PRESENTACIÓN) ----------
(function () {
    const ids = ['inicio', 'sobre-mi', 'habilidades', 'proyectos'];
    const nombres = ['Inicio', 'Sobre mí', 'Habilidades', 'Proyectos'];
    const slides = ids.map(id => document.getElementById(id));
    if (slides.some(s => !s)) return;
    document.body.classList.add('modo-slides');
    let actual = 0;

    const dots = document.createElement('div');
    dots.className = 'slide-dots';
    ids.forEach((id, i) => {
        const b = document.createElement('button');
        b.title = nombres[i];
        b.onclick = () => ir(i);
        dots.appendChild(b);
    });
    document.body.appendChild(dots);

    function ir(i) {
        i = Math.max(0, Math.min(ids.length - 1, i));
        actual = i;
        slides.forEach((s, k) => {
            s.classList.toggle('slide-activa', k === i);
            s.classList.toggle('slide-izq', k < i);
            s.classList.toggle('slide-der', k > i);
        });
        document.querySelectorAll('header ul a, .sidebar ul a[href^="#"]').forEach(a =>
            a.classList.toggle('nav-activo', a.getAttribute('href') === '#' + ids[i]));
        dots.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i));
        slides[i].scrollTop = 0;
        history.replaceState(null, '', '#' + ids[i]);
    }
    window.irASlide = id => ir(ids.indexOf(id));

    document.addEventListener('click', e => {
        const a = e.target.closest('a[href^="#"]');
        if (!a) return;
        const id = a.getAttribute('href').slice(1);
        if (!ids.includes(id)) return;
        e.preventDefault();
        ir(ids.indexOf(id));
        const sb = document.querySelector('.sidebar');
        if (sb && sb.classList.contains('open-sidebar')) { sb.classList.remove('open-sidebar'); sb.classList.add('close-sidebar'); }
    });

    const btnVer = document.querySelector('.hero-info button');
    if (btnVer) btnVer.onclick = () => ir(3);

    document.addEventListener('keydown', e => {
        if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
        if (e.key === 'ArrowRight') ir(actual + 1);
        if (e.key === 'ArrowLeft') ir(actual - 1);
    });

    let x0 = null, y0 = null;
    document.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    document.addEventListener('touchend', e => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && !e.target.closest('#chatbot-window')) ir(actual + (dx < 0 ? 1 : -1));
        x0 = null;
    }, { passive: true });

    // El bot ahora primero cambia al lado de Proyectos
    const _irSemanaBase = window.irASemanaBot;
    window.irASemanaBot = n => { ir(3); setTimeout(() => _irSemanaBase && _irSemanaBase(n), 850); };

    const h = location.hash.slice(1);
    ir(ids.includes(h) ? ids.indexOf(h) : 0);
})();
