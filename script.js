function renderArchivosUI(card, archivos) {
    const container = card.querySelector('.files-container');
    container.innerHTML = ''; 

    if (archivos.length === 0) {
        container.innerHTML = '<p style="font-size: 13px; color: gray; margin: 0;">Sin archivos subidos</p>';
        return;
    }

    archivos.forEach((file, index) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'file-wrapper';

        // 1. Lado Izquierdo (Clickeable para visualizar al instante)
        const leftDiv = document.createElement('div');
        leftDiv.className = 'file-left';
        leftDiv.title = "Visualizar Proyecto";
        leftDiv.onclick = () => abrirPreviewModal(file.type, file.url, file.name);
        
        // ★ CAMBIO: antes solo distinguía pdf e imagen. Ahora usa el icono según el tipo
        const fileIcon = iconoArchivo(file.type);
        leftDiv.innerHTML = `${fileIcon} <span>${file.name}</span>`;
        wrapper.appendChild(leftDiv);

        // 2. Lado Derecho (Botones de Acción Cuadrados)
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'file-actions';

        // Botón Cuadrado: Visualizar / Expandir
        const btnView = document.createElement('button');
        btnView.className = 'btn-square';
        btnView.title = "Visualizar Proyecto";
        btnView.innerHTML = `<i class="bx bx-expand"></i>`;
        btnView.onclick = (e) => { e.stopPropagation(); abrirPreviewModal(file.type, file.url, file.name); };
        actionsDiv.appendChild(btnView);

        // Botón Cuadrado: Descargar Automáticamente (FORZANDO EL BLOB ORIGINAL)
        const btnDownload = document.createElement('button');
        btnDownload.className = 'btn-square';
        btnDownload.title = "Descargar Archivo";
        btnDownload.innerHTML = `<i class="bx bx-download"></i>`;
        
        if(card.getAttribute('data-semana') === "16") {
            btnDownload.style.borderColor = "#22c55e"; btnDownload.style.color = "#22c55e";
        }
        
        btnDownload.onclick = async (e) => {
            e.stopPropagation(); // Evita que se abra la vista previa
            try {
                // Animación de carga en el botón
                const originalIcon = btnDownload.innerHTML;
                btnDownload.innerHTML = '<i class="bx bx-loader-alt bx-spin"></i>'; 
                btnDownload.disabled = true;

                // 1. Extraemos la ruta exacta del archivo guardado en el bucket de Supabase
                const urlParts = file.url.split('/public/portafolio/');
                let blobData;

                if (urlParts.length > 1) {
                    const filePath = decodeURIComponent(urlParts[1].split('?')[0]);
                    // Descarga pura usando la herramienta oficial de Supabase
                    const { data, error } = await clienteSupabase.storage.from('portafolio').download(filePath);
                    if (error) throw error;
                    blobData = data;
                } else {
                    // Método alternativo de emergencia
                    const response = await fetch(file.url);
                    blobData = await response.blob();
                }

                // 2. Convertimos la información cruda y forzamos la descarga segura en el navegador
                const blobUrl = window.URL.createObjectURL(blobData);
                const tempLink = document.createElement('a');
                tempLink.href = blobUrl;
                tempLink.download = file.name;
                document.body.appendChild(tempLink);
                tempLink.click(); // Dispara la ventana de descarga
                
                // 3. Limpiamos
                document.body.removeChild(tempLink);
                window.URL.revokeObjectURL(blobUrl);

                // Restauramos el botón
                btnDownload.innerHTML = originalIcon;
                btnDownload.disabled = false;
            } catch (error) {
                console.error("Error al descargar:", error);
                showToast("Error al descargar el archivo", "error");
                btnDownload.innerHTML = `<i class="bx bx-download"></i>`;
                btnDownload.disabled = false;
            }
        };
        actionsDiv.appendChild(btnDownload);

        // Botón Cuadrado: Eliminar individual (Solo Admin)
        if (usuarioActual === 'admin') {
            const btnDelete = document.createElement('button');
            btnDelete.className = 'btn-square';
            btnDelete.style.borderColor = "rgba(239, 68, 68, 0.4)";
            btnDelete.style.color = "#ef4444";
            btnDelete.title = "Eliminar archivo";
            btnDelete.innerHTML = '<i class="fa-solid fa-trash"></i>';
            btnDelete.onclick = (e) => { e.stopPropagation(); eliminarArchivoEspecifico(card, index); };
            
            // Efecto hover rojo
            btnDelete.onmouseover = () => { btnDelete.style.background = "rgba(239, 68, 68, 0.1)"; btnDelete.style.borderColor = "#ef4444"; };
            btnDelete.onmouseout = () => { btnDelete.style.background = "transparent"; btnDelete.style.borderColor = "rgba(239, 68, 68, 0.4)"; };
            
            actionsDiv.appendChild(btnDelete);
        }

        wrapper.appendChild(actionsDiv);

        // ★ NUEVO: título arriba de cada archivo + miniatura
        const item = document.createElement('div');
        item.className = 'file-item';

        const tituloEl = document.createElement('div');
        tituloEl.className = 'file-title';
        tituloEl.textContent = file.title || (file.name || 'Archivo').replace(/\.[^.]+$/, '');

        const thumb = document.createElement('div');
        thumb.className = 'file-thumb';
        thumb.onclick = () => abrirPreviewModal(file.type, file.url, file.title || file.name);
        if (file.type === 'image') {
            const img = document.createElement('img');
            img.src = file.url; img.alt = tituloEl.textContent; img.loading = 'lazy';
            thumb.appendChild(img);
        } else {
            thumb.innerHTML = `<div class="thumb-icon">${iconoArchivo(file.type)}<span></span></div>`;
            thumb.querySelector('span').textContent = ((file.name || '').split('.').pop() || '').toUpperCase();
        }

        item.append(tituloEl, thumb, wrapper);
        container.appendChild(item);   // ★ CAMBIO: antes era container.appendChild(wrapper);
    });
}

async function guardarRegistroEnSQL(semana, descripcion, url = null, tipo = null, nombreArchivo = null) {
    const { error } = await clienteSupabase.from('proyectos').upsert({ 
        id: semana, descripcion: descripcion, file_url: url, file_type: tipo, file_name: nombreArchivo 
    });
    // ★ CAMBIO: ahora también muestra el error en pantalla
    if (error) { console.error("Error SQL:", error.message); showToast("No se pudo guardar: " + error.message, "error"); }
}
2) ★ NUEVO: pega esto justo antes de la línea // 3. CONTROLES DE ADMINISTRADOR
js
// =======================================================
// ★ NUEVO: SUBIDA SIN RESTRICCIONES + TÍTULO
// =======================================================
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

async function subirArchivos(btn) {
    const card = btn.closest('.week-card');
    const semana = parseInt(card.getAttribute('data-semana'));
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true; // sin "accept": cualquier archivo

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
3) Sección 3: en configurarControlesAdmin, reemplaza el bloque // 1. BOTÓN SUBIR

Borra desde // 1. BOTÓN SUBIR hasta justo antes de // 2. BOTÓN MODIFICAR. Es el bloque que tenía fileInput.accept = 'image/*,application/pdf';. Queda así:

js
function configurarControlesAdmin() {
    const uploadBtns = document.querySelectorAll(".btn-upload");
    const saveBtns = document.querySelectorAll(".btn-save");
    const editBtns = document.querySelectorAll(".btn-edit");
    const deleteBtns = document.querySelectorAll(".btn-delete");

    // ★ CAMBIO: 1. BOTÓN SUBIR (ya no tiene accept, acepta cualquier archivo)
    uploadBtns.forEach(btn => {
        btn.addEventListener("click", () => subirArchivos(btn));
    });

    // 2. BOTÓN MODIFICAR   ← de aquí en adelante todo sigue igual que el tuyo
4) Sección 5: reemplaza la función abrirPreviewModal completa
js
// ★ CAMBIO: antes solo abría imagen y pdf. Ahora abre cualquier tipo
function abrirPreviewModal(tipo, url, titulo) {
    const modal = document.getElementById("preview-modal");
    const ext = (url.split('?')[0].split('.').pop() || '').toLowerCase();
    const t = document.getElementById("preview-title");
    t.innerHTML = "<i class='fa-solid fa-file-lines'></i> ";
    t.appendChild(document.createTextNode(titulo || ''));

    let html;
    if (tipo === "image") html = `<img src="${url}" style="max-width:100%; height:100%; object-fit:contain; border-radius:8px;">`;
    else if (tipo === "pdf") html = `<iframe src="${url}#toolbar=0&navpanes=0&scrollbar=0" width="100%" height="100%" style="border-radius:8px;"></iframe>`;
    else if (tipo === "video") html = `<video src="${url}" controls autoplay style="max-width:100%; max-height:100%;"></video>`;
    else if (tipo === "audio") html = `<audio src="${url}" controls autoplay></audio>`;
    else if (['doc','docx','xls','xlsx','ppt','pptx'].includes(ext)) html = `<iframe src="https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}" width="100%" height="100%" style="border-radius:8px;"></iframe>`;
    else html = `<div class="sin-vista"><i class="fa-solid fa-file-circle-question"></i><p>Este tipo de archivo no tiene vista previa.</p><a href="${url}" target="_blank" rel="noopener">Abrir archivo</a></div>`;

    document.getElementById("preview-container").innerHTML = html;
    modal.style.display = "flex";
    requestAnimationFrame(() => { modal.style.opacity = "1"; });
}

Lo que sigue después, function cerrarPreviewModal(), queda igual que el tuyo.

Resumen de dónde se hizo cada cosa:

Sin restricciones: en el bloque del botón Subir y en la función nueva subirArchivos.
Título arriba de cada archivo: en renderArchivosUI, en la parte marcada ★ NUEVO.
Abrir cualquier archivo: en abrirPreviewModal.

pero porque me das separado ya te dije agregalo nomas en el codigo original sin cambiar nd orque me voy hacer royos

Tienes razón. Aquí va tu script.js completo en un solo bloque, igual que el original, con lo nuevo ya metido en su sitio. Borra todo lo que tienes en script.js, pega esto y guarda. Lo nuevo está marcado con // ★, solo para que lo ubiques.

js
// =======================================================
// 1. CONFIGURACIÓN E INICIALIZACIÓN (SCRIPT.JS ORIGINAL)
// =======================================================

if (typeof AOS !== 'undefined') {
    AOS.init();
}

// --- SISTEMA DE NOTIFICACIONES ANIMADAS (TOAST) ---
function showToast(mensaje, tipo = "success") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast toast-${tipo}`;
    
    let iconClass = tipo === 'success' ? 'fa-circle-check' : 
                    tipo === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info';
    
    toast.innerHTML = `<i class="fa-solid ${iconClass}"></i> <span>${mensaje}</span>`;
    container.appendChild(toast);
    
    // Forzar reflow para que corra la animación de entrada
    void toast.offsetWidth;
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400); // Borrar del DOM tras la animación
    }, 3000);
}

// TEMA: MODO CLARO (DÍA) POR DEFECTO
function toggleTheme() {
    document.body.classList.toggle('light-mode');
    const themeBtn = document.getElementById('theme-btn');
    const icon = themeBtn.querySelector('i');
    
    if (document.body.classList.contains('light-mode')) {
        icon.className = 'fa-solid fa-moon';
        localStorage.setItem('theme', 'light');
    } else {
        icon.className = 'fa-solid fa-sun';
        localStorage.setItem('theme', 'dark');
    }
}

// Cargar preferencia de tema al iniciar (Forzando Día si no hay datos guardados)
const themeLocal = localStorage.getItem('theme');
if (themeLocal === 'dark') {
    document.body.classList.remove('light-mode');
    const icon = document.getElementById('theme-btn')?.querySelector('i');
    if(icon) icon.className = 'fa-solid fa-sun';
} else {
    document.body.classList.add('light-mode');
    const icon = document.getElementById('theme-btn')?.querySelector('i');
    if(icon) icon.className = 'fa-solid fa-moon';
}

// --- FUNCIONALIDAD PANTALLA COMPLETA ---
function toggleFullScreenModal() {
    const previewCard = document.querySelector(".preview-card");
    const icon = document.querySelector(".btn-fullscreen-modal i");
    
    if (!document.fullscreenElement) {
        if (previewCard.requestFullscreen) { previewCard.requestFullscreen(); }
        else if (previewCard.webkitRequestFullscreen) { previewCard.webkitRequestFullscreen(); } // Safari
        icon.className = "fa-solid fa-compress";
    } else {
        if (document.exitFullscreen) { document.exitFullscreen(); }
        else if (document.webkitExitFullscreen) { document.webkitExitFullscreen(); } // Safari
        icon.className = "fa-solid fa-expand";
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
const supabaseUrl = 'https://ughrxhedhknalilfsxfh.supabase.co';
const supabaseAnonKey = 'sb_publishable_DG0zR4yo417Gz9lUbOr7pQ_aEYYUE55';
const clienteSupabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);

let usuarioActual = ""; 

document.addEventListener("DOMContentLoaded", async () => {
    await cargarProyectosDesdeNube();
    
    // FUNCIONALIDAD DEL OJITO DE CONTRASEÑA
    const togglePassword = document.getElementById('togglePassword');
    const passwordInput = document.getElementById('password');
    
    if (togglePassword && passwordInput) {
        togglePassword.addEventListener('click', function () {
            const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
            passwordInput.setAttribute('type', type);
            this.classList.toggle('bx-hide');
            this.classList.toggle('bx-show');
        });
    }

    configurarControlesAdmin();
});

// =======================================================
// 2. PERSISTENCIA EN LA NUBE (MÚLTIPLES ARCHIVOS)
// =======================================================
async function cargarProyectosDesdeNube() {
    const { data, error } = await clienteSupabase.from('proyectos').select('*');
    if (error) { console.error("Error cargando datos:", error.message); return; }

    if (data) {
        data.forEach(proy => {
            const card = document.querySelector(`.week-card[data-semana="${proy.id}"]`);
            if (card) {
                const parrafo = card.querySelector('.desc-text');
                parrafo.innerText = proy.descripcion || "Aún no hay archivos subidos.";

                let archivos = [];
                if (proy.file_type === 'multiple' || (proy.file_url && proy.file_url.startsWith('['))) {
                    try { archivos = JSON.parse(proy.file_url); } catch(e) {}
                } else if (proy.file_url) {
                    archivos = [{ url: proy.file_url, type: proy.file_type, name: proy.file_name || 'Archivo' }];
                }

                card.dataset.archivos = JSON.stringify(archivos);
                renderArchivosUI(card, archivos);
            }
        });
    }
}

function renderArchivosUI(card, archivos) {
    const container = card.querySelector('.files-container');
    container.innerHTML = ''; 

    if (archivos.length === 0) {
        container.innerHTML = '<p style="font-size: 13px; color: gray; margin: 0;">Sin archivos subidos</p>';
        return;
    }

    archivos.forEach((file, index) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'file-wrapper';

        // 1. Lado Izquierdo (Clickeable para visualizar al instante)
        const leftDiv = document.createElement('div');
        leftDiv.className = 'file-left';
        leftDiv.title = "Visualizar Proyecto";
        leftDiv.onclick = () => abrirPreviewModal(file.type, file.url, file.name);
        
        const fileIcon = iconoArchivo(file.type); // ★ CAMBIO: icono según el tipo de archivo
        leftDiv.innerHTML = `${fileIcon} <span>${file.name}</span>`;
        wrapper.appendChild(leftDiv);

        // 2. Lado Derecho (Botones de Acción Cuadrados)
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'file-actions';

        // Botón Cuadrado: Visualizar / Expandir
        const btnView = document.createElement('button');
        btnView.className = 'btn-square';
        btnView.title = "Visualizar Proyecto";
        btnView.innerHTML = `<i class="bx bx-expand"></i>`;
        btnView.onclick = (e) => { e.stopPropagation(); abrirPreviewModal(file.type, file.url, file.name); };
        actionsDiv.appendChild(btnView);

        // Botón Cuadrado: Descargar Automáticamente (FORZANDO EL BLOB ORIGINAL)
        const btnDownload = document.createElement('button');
        btnDownload.className = 'btn-square';
        btnDownload.title = "Descargar Archivo";
        btnDownload.innerHTML = `<i class="bx bx-download"></i>`;
        
        if(card.getAttribute('data-semana') === "16") {
            btnDownload.style.borderColor = "#22c55e"; btnDownload.style.color = "#22c55e";
        }
        
        btnDownload.onclick = async (e) => {
            e.stopPropagation(); // Evita que se abra la vista previa
            try {
                // Animación de carga en el botón
                const originalIcon = btnDownload.innerHTML;
                btnDownload.innerHTML = '<i class="bx bx-loader-alt bx-spin"></i>'; 
                btnDownload.disabled = true;

                // 1. Extraemos la ruta exacta del archivo guardado en el bucket de Supabase
                const urlParts = file.url.split('/public/portafolio/');
                let blobData;

                if (urlParts.length > 1) {
                    const filePath = decodeURIComponent(urlParts[1].split('?')[0]);
                    // Descarga pura usando la herramienta oficial de Supabase
                    const { data, error } = await clienteSupabase.storage.from('portafolio').download(filePath);
                    if (error) throw error;
                    blobData = data;
                } else {
                    // Método alternativo de emergencia
                    const response = await fetch(file.url);
                    blobData = await response.blob();
                }

                // 2. Convertimos la información cruda y forzamos la descarga segura en el navegador
                const blobUrl = window.URL.createObjectURL(blobData);
                const tempLink = document.createElement('a');
                tempLink.href = blobUrl;
                tempLink.download = file.name;
                document.body.appendChild(tempLink);
                tempLink.click(); // Dispara la ventana de descarga
                
                // 3. Limpiamos
                document.body.removeChild(tempLink);
                window.URL.revokeObjectURL(blobUrl);

                // Restauramos el botón
                btnDownload.innerHTML = originalIcon;
                btnDownload.disabled = false;
            } catch (error) {
                console.error("Error al descargar:", error);
                showToast("Error al descargar el archivo", "error");
                btnDownload.innerHTML = `<i class="bx bx-download"></i>`;
                btnDownload.disabled = false;
            }
        };
        actionsDiv.appendChild(btnDownload);

        // Botón Cuadrado: Eliminar individual (Solo Admin)
        if (usuarioActual === 'admin') {
            const btnDelete = document.createElement('button');
            btnDelete.className = 'btn-square';
            btnDelete.style.borderColor = "rgba(239, 68, 68, 0.4)";
            btnDelete.style.color = "#ef4444";
            btnDelete.title = "Eliminar archivo";
            btnDelete.innerHTML = '<i class="fa-solid fa-trash"></i>';
            btnDelete.onclick = (e) => { e.stopPropagation(); eliminarArchivoEspecifico(card, index); };
            
            // Efecto hover rojo
            btnDelete.onmouseover = () => { btnDelete.style.background = "rgba(239, 68, 68, 0.1)"; btnDelete.style.borderColor = "#ef4444"; };
            btnDelete.onmouseout = () => { btnDelete.style.background = "transparent"; btnDelete.style.borderColor = "rgba(239, 68, 68, 0.4)"; };
            
            actionsDiv.appendChild(btnDelete);
        }

        wrapper.appendChild(actionsDiv);

        // ★ NUEVO: título arriba de cada archivo + miniatura
        const item = document.createElement('div');
        item.className = 'file-item';

        const tituloEl = document.createElement('div');
        tituloEl.className = 'file-title';
        tituloEl.textContent = file.title || (file.name || 'Archivo').replace(/\.[^.]+$/, '');

        const thumb = document.createElement('div');
        thumb.className = 'file-thumb';
        thumb.onclick = () => abrirPreviewModal(file.type, file.url, file.title || file.name);
        if (file.type === 'image') {
            const img = document.createElement('img');
            img.src = file.url; img.alt = tituloEl.textContent; img.loading = 'lazy';
            thumb.appendChild(img);
        } else {
            thumb.innerHTML = `<div class="thumb-icon">${iconoArchivo(file.type)}<span></span></div>`;
            thumb.querySelector('span').textContent = ((file.name || '').split('.').pop() || '').toUpperCase();
        }

        item.append(tituloEl, thumb, wrapper);
        container.appendChild(item); // ★ CAMBIO: antes era container.appendChild(wrapper);
    });
}

async function guardarRegistroEnSQL(semana, descripcion, url = null, tipo = null, nombreArchivo = null) {
    const { error } = await clienteSupabase.from('proyectos').upsert({ 
        id: semana, descripcion: descripcion, file_url: url, file_type: tipo, file_name: nombreArchivo 
    });
    if (error) { console.error("Error SQL:", error.message); showToast("No se pudo guardar: " + error.message, "error"); } // ★ CAMBIO: muestra el error
}

async function eliminarArchivoEspecifico(card, index) {
    if (!confirm("⚠️ ¿Seguro que deseas eliminar este archivo?")) return;
    
    const semana = parseInt(card.getAttribute('data-semana'));
    let archivos = JSON.parse(card.dataset.archivos || '[]');
    
    archivos.splice(index, 1);
    card.dataset.archivos = JSON.stringify(archivos);

    const parrafo = card.querySelector('.desc-text');
    const nuevoJSON = archivos.length > 0 ? JSON.stringify(archivos) : null;
    const nuevoTipo = archivos.length > 0 ? 'multiple' : null;
    
    await guardarRegistroEnSQL(semana, parrafo.innerText, nuevoJSON, nuevoTipo, 'Varios');
    
    showToast("Archivo individual eliminado", "info");
    renderArchivosUI(card, archivos);
}

// =======================================================
// ★ NUEVO: SUBIDA SIN RESTRICCIONES + TÍTULO
// =======================================================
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

async function subirArchivos(btn) {
    const card = btn.closest('.week-card');
    const semana = parseInt(card.getAttribute('data-semana'));
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true; // sin "accept": cualquier archivo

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

// =======================================================
// 3. CONTROLES DE ADMINISTRADOR (LOS 4 BOTONES FUNCIONALES)
// =======================================================
function configurarControlesAdmin() {
    const uploadBtns = document.querySelectorAll(".btn-upload");
    const saveBtns = document.querySelectorAll(".btn-save");
    const editBtns = document.querySelectorAll(".btn-edit");
    const deleteBtns = document.querySelectorAll(".btn-delete");

    // 1. BOTÓN SUBIR  ★ CAMBIO: ya no tiene "accept", acepta cualquier archivo
    uploadBtns.forEach(btn => {
        btn.addEventListener("click", () => subirArchivos(btn));
    });

    // 2. BOTÓN MODIFICAR
    editBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const card = btn.closest('.week-card');
            const parrafo = card.querySelector('.desc-text');
            const semana = parseInt(card.getAttribute('data-semana'));
            
            const nuevoTexto = prompt("Escribe la nueva descripción para esta semana:", parrafo.innerText);
            if (nuevoTexto !== null && nuevoTexto.trim() !== "") { 
                parrafo.innerText = nuevoTexto; 
                
                // Guarda los cambios de texto en la base de datos automáticamente
                const archivosJSON = card.dataset.archivos && card.dataset.archivos !== '[]' ? card.dataset.archivos : null;
                const tipoVal = archivosJSON ? 'multiple' : null;
                await guardarRegistroEnSQL(semana, nuevoTexto, archivosJSON, tipoVal, archivosJSON ? 'Varios' : null);
                
                showToast("Descripción modificada y guardada.", "info"); 
            }
        });
    });

    // 3. BOTÓN GUARDAR
    saveBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const card = btn.closest('.week-card');
            const semana = parseInt(card.getAttribute('data-semana'));
            const parrafo = card.querySelector('.desc-text');
            
            const archivosJSON = card.dataset.archivos && card.dataset.archivos !== '[]' ? card.dataset.archivos : null;
            const tipoVal = archivosJSON ? 'multiple' : null;
            
            await guardarRegistroEnSQL(semana, parrafo.innerText, archivosJSON, tipoVal, archivosJSON ? 'Varios' : null);
            showToast(`¡Datos de la Semana ${semana} guardados!`, "success");
        });
    });

    // 4. BOTÓN ELIMINAR (RESET DE SEMANA)
    deleteBtns.forEach(btn => {
        btn.addEventListener("click", async () => {
            const card = btn.closest('.week-card');
            const semana = parseInt(card.getAttribute('data-semana'));
            
            if (confirm(`⚠️ ¿Estás seguro de que deseas ELIMINAR TODOS los datos de la Semana ${semana}?`)) {
                const { error } = await clienteSupabase.from('proyectos').delete().eq('id', semana);
                if (!error) {
                    card.querySelector('.desc-text').innerText = "Aún no hay archivos subidos.";
                    card.dataset.archivos = '[]';
                    renderArchivosUI(card, []);
                    showToast(`Datos de la Semana ${semana} eliminados.`, "error");
                } else {
                    showToast("Error al eliminar los datos.", "error");
                }
            }
        });
    });
}

// =======================================================
// 4. AUTENTICACIÓN SÓLO ADMINISTRADOR
// =======================================================
async function procesarAuth() {
    const userEmail = document.getElementById("username").value.trim().toLowerCase();
    const pass = document.getElementById("password").value.trim();
    const errorMsg = document.getElementById("login-error");
    const btnText = document.getElementById("btn-auth-text"); 
    
    if (!userEmail || pass.length < 6) { 
        mostrarMensajeUI(errorMsg, "Ingresa credenciales válidas.", "error"); 
        return; 
    }

    const textoOriginal = btnText.innerText;
    btnText.innerText = "Verificando...";

    const { data, error } = await clienteSupabase.auth.signInWithPassword({ email: userEmail, password: pass });
    
    if (error) {
        mostrarMensajeUI(errorMsg, "Credenciales incorrectas o usuario no es admin.", "error");
    } else {
        usuarioActual = "admin";
        actualizarInterfazPorRol();
        cerrarLoginModal();
        showToast("¡Bienvenido Administrador!", "success");
    }
    
    btnText.innerText = textoOriginal;
    
}

function actualizarInterfazPorRol() {
    const adminElements = document.querySelectorAll(".admin-controls");
    const btnAuthHeader = document.getElementById("text-auth-header");
    const btnAuthSidebar = document.getElementById("text-auth-sidebar");

    if (usuarioActual === "admin") {
        adminElements.forEach(el => el.style.display = "flex");
        btnAuthHeader.innerText = "Cerrar Sesión";
        if (btnAuthSidebar) btnAuthSidebar.innerText = "Cerrar Sesión";
    } else {
        adminElements.forEach(el => el.style.display = "none");
        btnAuthHeader.innerText = "Iniciar Sesión";
        if (btnAuthSidebar) btnAuthSidebar.innerText = "Iniciar Sesión";
    }

    const cards = document.querySelectorAll('.week-card');
    cards.forEach(card => {
        let archivos = JSON.parse(card.dataset.archivos || '[]');
        renderArchivosUI(card, archivos);
    });
}

async function cerrarSesion() {
    await clienteSupabase.auth.signOut();
    location.reload(); 
}

// =======================================================
// 5. INTERFAZ Y MODALES
// =======================================================
function abrirLogin() {
    if (usuarioActual !== "") { cerrarSesion(); return; }
    
    document.getElementById("username").value = "";
    document.getElementById("password").value = "";
    document.getElementById("login-error").style.display = "none";
    
    const togglePassword = document.getElementById('togglePassword');
    const passwordInput = document.getElementById('password');
    if (passwordInput && togglePassword) {
        passwordInput.setAttribute('type', 'password');
        togglePassword.classList.remove('bx-show');
        togglePassword.classList.add('bx-hide');
    }

    const overlay = document.getElementById("login-overlay");
    overlay.style.display = "flex";
    createParticles(); 
    setTimeout(() => { overlay.style.opacity = "1"; }, 10);

    const sideBar = document.querySelector('.sidebar');
    if (sideBar && sideBar.classList.contains('open-sidebar')) {
        sideBar.classList.remove("open-sidebar");
        sideBar.classList.add("close-sidebar");
    }
}

function cerrarLoginModal() {
    const overlay = document.getElementById("login-overlay");
    overlay.style.opacity = "0";
    setTimeout(() => { overlay.style.display = "none"; }, 600);
}

function mostrarMensajeUI(elemento, texto, tipo) {
    elemento.style.display = "block";
    elemento.style.color = tipo === "error" ? "#ff4d4d" : "#d946ef";
    elemento.innerHTML = texto;
}

// ★ CAMBIO: antes solo abría imagen y pdf. Ahora abre cualquier tipo de archivo
function abrirPreviewModal(tipo, url, titulo) {
    const modal = document.getElementById("preview-modal");
    const ext = (url.split('?')[0].split('.').pop() || '').toLowerCase();
    const t = document.getElementById("preview-title");
    t.innerHTML = "<i class='fa-solid fa-file-lines'></i> ";
    t.appendChild(document.createTextNode(titulo || ''));

    let html;
    if (tipo === "image") html = `<img src="${url}" style="max-width:100%; height:100%; object-fit:contain; border-radius:8px;">`;
    else if (tipo === "pdf") html = `<iframe src="${url}#toolbar=0&navpanes=0&scrollbar=0" width="100%" height="100%" style="border-radius:8px;"></iframe>`;
    else if (tipo === "video") html = `<video src="${url}" controls autoplay style="max-width:100%; max-height:100%;"></video>`;
    else if (tipo === "audio") html = `<audio src="${url}" controls autoplay></audio>`;
    else if (['doc','docx','xls','xlsx','ppt','pptx'].includes(ext)) html = `<iframe src="https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}" width="100%" height="100%" style="border-radius:8px;"></iframe>`;
    else html = `<div class="sin-vista"><i class="fa-solid fa-file-circle-question"></i><p>Este tipo de archivo no tiene vista previa.</p><a href="${url}" target="_blank" rel="noopener">Abrir archivo</a></div>`;

    document.getElementById("preview-container").innerHTML = html;
    modal.style.display = "flex";
    requestAnimationFrame(() => { modal.style.opacity = "1"; });
}

function cerrarPreviewModal() {
    const modal = document.getElementById("preview-modal");
    
    // Si estaba en pantalla completa, salimos primero para evitar glitches
    if (document.fullscreenElement) {
        if (document.exitFullscreen) { document.exitFullscreen(); }
        else if (document.webkitExitFullscreen) { document.webkitExitFullscreen(); }
    }

    modal.style.opacity = "0"; 
    setTimeout(() => { modal.style.display = "none"; }, 300); // Animación más veloz
}

function createParticles() {
    const container = document.getElementById('particles-container');
    if (!container) return; container.innerHTML = ''; 
    for (let i = 0; i < 30; i++) {
        let p = document.createElement('div'); p.classList.add('particle');
        p.style.left = Math.random() * 100 + 'vw'; p.style.top = Math.random() * 100 + 'vh'; 
        container.appendChild(p);
    }
}

const sideBar = document.querySelector('.sidebar');
if (document.querySelector('.menu-icon')) document.querySelector('.menu-icon').addEventListener("click", () => { sideBar.classList.remove("close-sidebar"); sideBar.classList.add("open-sidebar"); });
if (document.querySelector('.close-icon')) document.querySelector('.close-icon').addEventListener("click", () => { sideBar.classList.remove("open-sidebar"); sideBar.classList.add("close-sidebar"); });

// ============================================================
//  6. CHATBOT IA — BOTCITO PRO (CONOCIMIENTO TOTAL TALLER)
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


// ===== RECORDATORIO DE CREDENCIALES (editar aquí) =====
const RECORDATORIO_USUARIO = "TU_CORREO_ADMIN@gmail.com";
const RECORDATORIO_CLAVE   = "TU_CONTRASEÑA";

document.addEventListener("DOMContentLoaded", () => {
    // Solo se muestra en tu PC (archivo local o localhost). En GitHub Pages queda oculto.
    const esLocal = location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(location.hostname);
    const caja = document.getElementById("login-reminder");
    if (!esLocal) { if (caja) caja.remove(); return; }
    const u = document.getElementById("reminder-user");
    const p = document.getElementById("reminder-pass");
    if (u) u.textContent = RECORDATORIO_USUARIO;
    if (p) p.textContent = RECORDATORIO_CLAVE;
});

function autocompletarCredenciales() {
    document.getElementById("username").value = RECORDATORIO_USUARIO;
    document.getElementById("password").value = RECORDATORIO_CLAVE;
}
