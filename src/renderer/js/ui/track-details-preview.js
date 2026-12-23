/**
 * ORPHIRA - TRACK DETAILS PREVIEW
 * Автономный прототип информационной панели композиции.
 * HTML, CSS и JavaScript находятся в одном файле.
 */
(() => {
 'use strict';

 if (window.TrackDetailsPreview) return;

 const STYLE_ID = 'track-details-preview-styles';
 const OVERLAY_ID = 'track-details-preview-overlay';
  let displayedTrack = null;

 const icons = {
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  music: '<path d="M9 18V5l12-2v13M9 9l12-2"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h9v12H3z"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  audio: '<path d="M3 12h3l3-7 5 14 3-7h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M20 14v6H4V4h6"/>'
 };

 function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.info}</svg>`;
 }

 function getTrack() {
  const state = window.state;

  if (!state?.currentTrackId) return null;

  const lists = [
   state.library,
   state.playbackList,
   state.queue,
   state.currentList
  ];

  for (const list of lists) {
   if (!Array.isArray(list)) continue;

   const track = list.find(
    item => item?.id === state.currentTrackId
   );

   if (track) return track;
  }

  return null;
 }

 function getLanguage() {
  const language = String(window.i18n?.currentLang || 'en').toLowerCase().split('-')[0];
  return translations[language] ? language : 'en';
 }

 const translations = {
  ru: {
   heading: 'О композиции',
   track: 'КОМПОЗИЦИЯ',
   album: 'Альбом',
   artist: 'Исполнитель',
   albumArtist: 'Исполнитель альбома',
   year: 'Год',
   genre: 'Жанр',
   duration: 'Длительность',
   trackNumber: 'Номер трека',
   discNumber: 'Номер диска',
   musicInfo: 'Музыкальная информация',
   audioInfo: 'Качество звука',
   fileInfo: 'Информация о файле',
   story: 'История композиции',
   storyEmpty: 'Здесь появятся история создания, интересные факты и сведения из музыкальных энциклопедий.',
   storySource: 'В будущем: MusicBrainz · Wikipedia',
   format: 'Формат',
   codec: 'Кодек',
   bitrate: 'Битрейт',
   sampleRate: 'Частота дискретизации',
   bitDepth: 'Разрядность',
   channels: 'Каналы',
   filename: 'Название файла',
   filesize: 'Размер',
   location: 'Расположение',
   added: 'Добавлено',
   showFolder: 'Показать в папке',
   close: 'Закрыть',
   unknown: 'Неизвестно',
   noTrack: 'Сначала включите композицию',
   lossless: 'LOSSLESS',
   lossy: 'COMPRESSED'
  },
  en: {
   heading: 'Track details',
   track: 'TRACK',
   album: 'Album',
   artist: 'Artist',
   albumArtist: 'Album artist',
   year: 'Year',
   genre: 'Genre',
   duration: 'Duration',
   trackNumber: 'Track number',
   discNumber: 'Disc number',
   musicInfo: 'Music information',
   audioInfo: 'Audio quality',
   fileInfo: 'File information',
   story: 'Track story',
   storyEmpty: 'The story behind this track, interesting facts and information from music encyclopedias will appear here.',
   storySource: 'Coming later: MusicBrainz · Wikipedia',
   format: 'Format',
   codec: 'Codec',
   bitrate: 'Bitrate',
   sampleRate: 'Sample rate',
   bitDepth: 'Bit depth',
   channels: 'Channels',
   filename: 'File name',
   filesize: 'Size',
   location: 'Location',
   added: 'Added',
   showFolder: 'Show in folder',
   close: 'Close',
   unknown: 'Unknown',
   noTrack: 'Play a track first',
   lossless: 'LOSSLESS',
   lossy: 'COMPRESSED'
  }
 ,
  de: {
   heading: 'Track-Details', track: 'TITEL', album: 'Album', artist: 'Künstler', albumArtist: 'Album-Interpret', year: 'Jahr', genre: 'Genre', duration: 'Dauer', trackNumber: 'Titelnummer', discNumber: 'Disc-Nummer', musicInfo: 'Musikinformationen', audioInfo: 'Audioqualität', fileInfo: 'Dateiinformationen', story: 'Hintergrund zum Titel', storyEmpty: 'Hier erscheinen später die Entstehungsgeschichte, interessante Fakten und Informationen aus Musiklexika.', storySource: 'Demnächst: MusicBrainz · Wikipedia', format: 'Format', codec: 'Codec', bitrate: 'Bitrate', sampleRate: 'Abtastrate', bitDepth: 'Bittiefe', channels: 'Kanäle', filename: 'Dateiname', filesize: 'Größe', location: 'Speicherort', added: 'Hinzugefügt', showFolder: 'Im Ordner anzeigen', close: 'Schließen', unknown: 'Unbekannt', noTrack: 'Spiele zuerst einen Titel ab', lossless: 'LOSSLESS', lossy: 'KOMPRIMIERT'
  },
  es: {
   heading: 'Detalles de la pista', track: 'PISTA', album: 'Álbum', artist: 'Artista', albumArtist: 'Artista del álbum', year: 'Año', genre: 'Género', duration: 'Duración', trackNumber: 'Número de pista', discNumber: 'Número de disco', musicInfo: 'Información musical', audioInfo: 'Calidad de audio', fileInfo: 'Información del archivo', story: 'Historia de la pista', storyEmpty: 'Aquí aparecerán la historia de creación, datos interesantes e información de enciclopedias musicales.', storySource: 'Próximamente: MusicBrainz · Wikipedia', format: 'Formato', codec: 'Códec', bitrate: 'Tasa de bits', sampleRate: 'Frecuencia de muestreo', bitDepth: 'Profundidad de bits', channels: 'Canales', filename: 'Nombre del archivo', filesize: 'Tamaño', location: 'Ubicación', added: 'Añadido', showFolder: 'Mostrar en carpeta', close: 'Cerrar', unknown: 'Desconocido', noTrack: 'Reproduce una pista primero', lossless: 'SIN PÉRDIDA', lossy: 'COMPRIMIDO'
  },
  fr: {
   heading: 'Détails du morceau', track: 'MORCEAU', album: 'Album', artist: 'Artiste', albumArtist: 'Artiste de l’album', year: 'Année', genre: 'Genre', duration: 'Durée', trackNumber: 'Numéro de piste', discNumber: 'Numéro de disque', musicInfo: 'Informations musicales', audioInfo: 'Qualité audio', fileInfo: 'Informations du fichier', story: 'Histoire du morceau', storyEmpty: 'L’histoire de création, les anecdotes et les informations des encyclopédies musicales apparaîtront ici.', storySource: 'Bientôt : MusicBrainz · Wikipedia', format: 'Format', codec: 'Codec', bitrate: 'Débit binaire', sampleRate: 'Fréquence d’échantillonnage', bitDepth: 'Profondeur de bits', channels: 'Canaux', filename: 'Nom du fichier', filesize: 'Taille', location: 'Emplacement', added: 'Ajouté', showFolder: 'Afficher dans le dossier', close: 'Fermer', unknown: 'Inconnu', noTrack: 'Lancez d’abord un morceau', lossless: 'SANS PERTE', lossy: 'COMPRESSÉ'
  },
  it: {
   heading: 'Dettagli del brano', track: 'BRANO', album: 'Album', artist: 'Artista', albumArtist: 'Artista dell’album', year: 'Anno', genre: 'Genere', duration: 'Durata', trackNumber: 'Numero traccia', discNumber: 'Numero disco', musicInfo: 'Informazioni musicali', audioInfo: 'Qualità audio', fileInfo: 'Informazioni file', story: 'Storia del brano', storyEmpty: 'Qui appariranno la storia della creazione, curiosità e informazioni dalle enciclopedie musicali.', storySource: 'In arrivo: MusicBrainz · Wikipedia', format: 'Formato', codec: 'Codec', bitrate: 'Bitrate', sampleRate: 'Frequenza di campionamento', bitDepth: 'Profondità bit', channels: 'Canali', filename: 'Nome file', filesize: 'Dimensione', location: 'Percorso', added: 'Aggiunto', showFolder: 'Mostra nella cartella', close: 'Chiudi', unknown: 'Sconosciuto', noTrack: 'Riproduci prima un brano', lossless: 'SENZA PERDITA', lossy: 'COMPRESSO'
  },
  nl: {
   heading: 'Trackgegevens', track: 'NUMMER', album: 'Album', artist: 'Artiest', albumArtist: 'Albumartiest', year: 'Jaar', genre: 'Genre', duration: 'Speelduur', trackNumber: 'Tracknummer', discNumber: 'Schijfnummer', musicInfo: 'Muziekinformatie', audioInfo: 'Audiokwaliteit', fileInfo: 'Bestandsinformatie', story: 'Achtergrond van de track', storyEmpty: 'Hier verschijnen later het verhaal achter de track, interessante feiten en informatie uit muziekencyclopedieën.', storySource: 'Binnenkort: MusicBrainz · Wikipedia', format: 'Formaat', codec: 'Codec', bitrate: 'Bitrate', sampleRate: 'Samplefrequentie', bitDepth: 'Bitdiepte', channels: 'Kanalen', filename: 'Bestandsnaam', filesize: 'Grootte', location: 'Locatie', added: 'Toegevoegd', showFolder: 'Tonen in map', close: 'Sluiten', unknown: 'Onbekend', noTrack: 'Speel eerst een track af', lossless: 'LOSSLESS', lossy: 'GECOMPRESSEERD'
  },
  pl: {
   heading: 'Szczegóły utworu', track: 'UTWÓR', album: 'Album', artist: 'Wykonawca', albumArtist: 'Wykonawca albumu', year: 'Rok', genre: 'Gatunek', duration: 'Czas trwania', trackNumber: 'Numer utworu', discNumber: 'Numer płyty', musicInfo: 'Informacje muzyczne', audioInfo: 'Jakość dźwięku', fileInfo: 'Informacje o pliku', story: 'Historia utworu', storyEmpty: 'Tutaj pojawi się historia powstania, ciekawostki i informacje z encyklopedii muzycznych.', storySource: 'Wkrótce: MusicBrainz · Wikipedia', format: 'Format', codec: 'Kodek', bitrate: 'Przepływność', sampleRate: 'Częstotliwość próbkowania', bitDepth: 'Głębia bitowa', channels: 'Kanały', filename: 'Nazwa pliku', filesize: 'Rozmiar', location: 'Lokalizacja', added: 'Dodano', showFolder: 'Pokaż w folderze', close: 'Zamknij', unknown: 'Nieznany', noTrack: 'Najpierw odtwórz utwór', lossless: 'BEZSTRATNY', lossy: 'SKOMPRESOWANY'
  },
  pt: {
   heading: 'Detalhes da faixa', track: 'FAIXA', album: 'Álbum', artist: 'Artista', albumArtist: 'Artista do álbum', year: 'Ano', genre: 'Género', duration: 'Duração', trackNumber: 'Número da faixa', discNumber: 'Número do disco', musicInfo: 'Informações musicais', audioInfo: 'Qualidade de áudio', fileInfo: 'Informações do ficheiro', story: 'História da faixa', storyEmpty: 'Aqui aparecerão a história da criação, curiosidades e informações de enciclopédias musicais.', storySource: 'Em breve: MusicBrainz · Wikipedia', format: 'Formato', codec: 'Codec', bitrate: 'Taxa de bits', sampleRate: 'Frequência de amostragem', bitDepth: 'Profundidade de bits', channels: 'Canais', filename: 'Nome do ficheiro', filesize: 'Tamanho', location: 'Localização', added: 'Adicionado', showFolder: 'Mostrar na pasta', close: 'Fechar', unknown: 'Desconhecido', noTrack: 'Reproduza primeiro uma faixa', lossless: 'SEM PERDAS', lossy: 'COMPRIMIDO'
  }
 };

 function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
   '&': '&amp;',
   '<': '&lt;',
   '>': '&gt;',
   '"': '&quot;',
   "'": '&#39;'
  })[character]);
 }

 function formatDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return '';

  const total = Math.floor(value);
  const minutes = Math.floor(total / 60);
  const remaining = String(total % 60).padStart(2, '0');

  if (minutes >= 60) {
   return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${remaining}`;
  }

  return `${minutes}:${remaining}`;
 }

 function formatSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '';

  return `${(value / 1048576).toFixed(1)} MB`;
 }

 function formatDate(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleDateString(
   getLanguage() === 'ru' ? 'ru-RU' : 'en-US',
   { day: 'numeric', month: 'long', year: 'numeric' }
  );
 }

 function getFileName(path) {
  return String(path || '').replace(/\\/g, '/').split('/').pop() || '';
 }

 function row(label, value) {
  if (value === null || value === undefined || value === '') return '';

  return `
   <div class="tdp-data-row">
    <span class="tdp-data-label">${escapeHTML(label)}</span>
    <span class="tdp-data-value" title="${escapeHTML(value)}">${escapeHTML(value)}</span>
   </div>
  `;
 }

 function section(title, symbol, content) {
  if (!content.trim()) return '';

  return `
   <section class="tdp-section">
    <div class="tdp-section-heading">
     ${icon(symbol, 18)}
     <h3>${escapeHTML(title)}</h3>
    </div>
    <div class="tdp-section-content">${content}</div>
   </section>
  `;
 }

 function createStyles() {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;

  style.textContent = `
     #track-details-preview-overlay svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    pointer-events: none;
   }

   #track-details-preview-overlay .tdp-cover > svg {
    width: 55px;
    height: 55px;
   }

   #track-details-preview-overlay .tdp-section-heading > svg {
    width: 18px;
    height: 18px;
   }

   #track-details-preview-overlay .tdp-folder-button > svg {
    width: 18px;
    height: 18px;
   }

   #track-details-preview-overlay .tdp-close > svg {
    width: 18px;
    height: 18px;
   }
   #${OVERLAY_ID} {
    position: fixed;
    inset: 0;
    z-index: 20000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 28px;
    background: rgba(0, 0, 0, 0.58);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    opacity: 0;
    pointer-events: none;
    transition: opacity 240ms ease;
   }

   #${OVERLAY_ID}.tdp-visible {
    opacity: 1;
    pointer-events: auto;
   }

   #${OVERLAY_ID} .tdp-dialog {
    position: relative;
    width: min(760px, 100%);
    max-height: min(790px, calc(100vh - 56px));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    color: var(--text-primary);
    background: var(--modal-bg);
    border: 1px solid var(--glass-border);
    border-radius: 22px;
    box-shadow: 0 28px 100px rgba(0, 0, 0, 0.45);
    transform: translateY(20px) scale(0.97);
    transition: transform 300ms cubic-bezier(0.16, 1, 0.3, 1);
   }

   #${OVERLAY_ID}.tdp-visible .tdp-dialog {
    transform: translateY(0) scale(1);
   }

   #${OVERLAY_ID} .tdp-scroll {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 32px;
   }

   #${OVERLAY_ID} .tdp-topbar {
    padding-right: 48px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 30px;
   }

   #${OVERLAY_ID} .tdp-heading {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: var(--text-secondary);
   }

   #${OVERLAY_ID} .tdp-close {
       position: absolute;
    top: 24px;
    right: 24px;
    z-index: 10;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    background: var(--glass-bg);
    color: var(--text-primary);
    border: 1px solid var(--glass-border);
    border-radius: 50%;
    cursor: pointer;
    transition: background 160ms ease, transform 160ms ease;
   }

   #${OVERLAY_ID} .tdp-close:hover {
    background: var(--glass-hover);
    transform: rotate(90deg);
   }

   #${OVERLAY_ID} .tdp-hero {
    display: flex;
    align-items: center;
    gap: 27px;
    margin-bottom: 34px;
   }

   #${OVERLAY_ID} .tdp-cover {
    width: 176px;
    height: 176px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: 15px;
    background: var(--glass-bg);
    color: var(--text-muted);
    box-shadow: 0 12px 36px rgba(0, 0, 0, 0.28);
   }

   #${OVERLAY_ID} .tdp-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
   }

   #${OVERLAY_ID} .tdp-hero-meta {
    min-width: 0;
    flex: 1;
   }

   #${OVERLAY_ID} .tdp-eyebrow {
    margin-bottom: 10px;
    font-size: 11px;
    font-weight: 750;
    letter-spacing: 0.14em;
    color: var(--accent-pink);
   }

   #${OVERLAY_ID} .tdp-track-title {
    font-size: clamp(25px, 3vw, 36px);
    font-weight: 750;
    line-height: 1.13;
    overflow-wrap: anywhere;
    margin-bottom: 12px;
   }

   #${OVERLAY_ID} .tdp-track-artist {
    font-size: 15px;
    color: var(--text-secondary);
    line-height: 1.5;
    margin-bottom: 8px;
   }

   #${OVERLAY_ID} .tdp-track-album {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.5;
   }

   #${OVERLAY_ID} .tdp-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-top: 16px;
   }

   #${OVERLAY_ID} .tdp-badge {
    padding: 6px 10px;
    border-radius: 6px;
    background: var(--glass-bg);
    border: 1px solid var(--glass-border);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--text-secondary);
   }

   #${OVERLAY_ID} .tdp-badge.tdp-quality {
    color: var(--accent-cyan);
    border-color: var(--glass-border);
   }

   #${OVERLAY_ID} .tdp-section {
    margin-top: 15px;
    margin-bottom: 25px;
   }

   #${OVERLAY_ID} .tdp-section-heading {
    display: flex;
    align-items: center;
    gap: 11px;
    margin-bottom: 14px;
    color: var(--accent-pink);
   }

   #${OVERLAY_ID} .tdp-section-heading h3 {
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0;
   }

   #${OVERLAY_ID} .tdp-section-content {
    padding: 8px 18px;
    background: var(--glass-bg);
    border: 1px solid var(--glass-border);
    border-radius: 13px;
   }

   #${OVERLAY_ID} .tdp-data-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 24px;
    padding: 12px 0;
    font-size: 12px;
    line-height: 1.5;
   }

   #${OVERLAY_ID} .tdp-data-row + .tdp-data-row {
    border-top: 1px solid var(--glass-border);
   }

   #${OVERLAY_ID} .tdp-data-label {
    flex-shrink: 0;
    color: var(--text-secondary);
   }

   #${OVERLAY_ID} .tdp-data-value {
    min-width: 0;
    max-width: 70%;
    color: var(--text-primary);
    font-weight: 550;
    text-align: right;
    overflow-wrap: anywhere;
   }

   #${OVERLAY_ID} .tdp-story {
    padding: 20px;
    border: 1px solid var(--glass-border);
    border-radius: 13px;
    background: var(--glass-bg);
   }

   #${OVERLAY_ID} .tdp-story-description {
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 1.8;
   }

   #${OVERLAY_ID} .tdp-story-source {
    margin-top: 13px;
    font-size: 10px;
    color: var(--text-muted);
   }

   #${OVERLAY_ID} .tdp-footer {
    display: flex;
    justify-content: flex-end;
    padding: 16px 32px;
    border-top: 1px solid var(--glass-border);
    background: var(--modal-bg);
   }

   #${OVERLAY_ID} .tdp-folder-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    padding: 10px 15px;
    color: var(--text-primary);
    background: var(--glass-bg);
    border: 1px solid var(--glass-border);
    border-radius: 9px;
    font-family: inherit;
    font-size: 12px;
    font-weight: 650;
    cursor: pointer;
    transition: background 160ms ease;
   }

   #${OVERLAY_ID} .tdp-folder-button:hover {
    background: var(--glass-hover);
   }

   #${OVERLAY_ID} .tdp-folder-button:disabled {
    opacity: 0.4;
    cursor: default;
   }

   @media (max-width: 620px) {
    #${OVERLAY_ID} {
     padding: 12px;
    }

    #${OVERLAY_ID} .tdp-dialog {
     max-height: calc(100vh - 24px);
     border-radius: 15px;
    }

    #${OVERLAY_ID} .tdp-scroll {
     padding: 20px;
    }

    #${OVERLAY_ID} .tdp-hero {
     flex-direction: column;
     align-items: flex-start;
    }

    #${OVERLAY_ID} .tdp-cover {
     width: 140px;
     height: 140px;
    }

    #${OVERLAY_ID} .tdp-footer {
     padding: 14px 20px;
    }
   }

   @media (prefers-reduced-motion: reduce) {
    #${OVERLAY_ID},
    #${OVERLAY_ID} .tdp-dialog {
     transition: none;
    }
   }
  `;

  document.head.appendChild(style);
 }

 function createOverlay() {
  let overlay = document.getElementById(OVERLAY_ID);
  if (overlay) return overlay;

  overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;

  overlay.innerHTML = `
   <div class="tdp-dialog" role="dialog" aria-modal="true" aria-labelledby="tdp-dialog-heading">
    <div class="tdp-scroll" id="tdp-scroll"></div>
    <div class="tdp-footer">
     <button class="tdp-folder-button" id="tdp-folder-button" type="button">
      ${icon('folder')}
      <span id="tdp-folder-label"></span>
     </button>
    </div>
   </div>
  `;

  document.body.appendChild(overlay);

  overlay.addEventListener('pointerdown', event => {
   if (event.target === overlay) close();
  });

  overlay.addEventListener('click', event => {
   if (event.target.closest('.tdp-close')) close();
  });

  overlay.querySelector('#tdp-folder-button').addEventListener('click', async () => {
   const track = displayedTrack || getTrack();
      if (!track?.path || !window.api?.os?.showItem) return;

   try {
    await window.api.os.showItem(track.path);
   } catch (error) {
    console.error('[TrackDetailsPreview] Show folder failed:', error);
   }
  });

  return overlay;
 }

 function render() {
  const track = displayedTrack || getTrack();
  if (!track) return false;

  const t = translations[getLanguage()];
  const overlay = createOverlay();
  const scroll = overlay.querySelector('#tdp-scroll');

  const extension = getFileName(track.path).split('.').pop().toUpperCase();
  const codec = String(track.codec || '').toUpperCase();
  const format = String(track.container || extension || '').toUpperCase();

  const losslessFormats = ['FLAC', 'WAV', 'ALAC', 'APE', 'AIFF', 'WAVPACK'];
  const isLossless = losslessFormats.includes(format) || losslessFormats.includes(codec);

  const sampleRate = Number(track.sampleRate);
  const sampleRateText = sampleRate > 0
   ? `${Number((sampleRate / 1000).toFixed(2))} kHz`
   : '';

  const bits = Number(track.bitsPerSample);
  const bitDepthText = bits > 0 ? `${bits}-bit` : '';

  const bitrate = Number(track.bitrate);
  const bitrateText = bitrate > 0
   ? `${Math.round(bitrate > 10000 ? bitrate / 1000 : bitrate)} kbps`
   : '';

  const channels = Number(track.channels);
  const channelText = channels === 2
   ? 'Stereo'
   : channels === 1
    ? 'Mono'
    : channels > 0
     ? String(channels)
     : '';

  const musicRows = [
   row(t.album, track.album),
   row(t.artist, track.artist),
   row(t.albumArtist, track.albumArtist),
   row(t.year, track.year),
   row(t.genre, track.genre),
   row(t.duration, formatDuration(track.duration)),
   row(t.trackNumber, track.trackNumber),
   row(t.discNumber, track.discNumber)
  ].join('');

  const audioRows = [
   row(t.format, format),
   row(t.codec, codec),
   row(t.bitrate, bitrateText),
   row(t.sampleRate, sampleRateText),
   row(t.bitDepth, bitDepthText),
   row(t.channels, channelText)
  ].join('');

  const fileRows = [
   row(t.filename, getFileName(track.path)),
   row(t.filesize, formatSize(track.fileSize || track.size)),
   row(t.added, formatDate(track.addedAt)),
   row(t.location, track.path)
  ].join('');

  const badges = [
   format,
   bitDepthText,
   sampleRateText
  ].filter(Boolean);

  if (format && (isLossless || codec)) {
   badges.push(isLossless ? t.lossless : t.lossy);
  }

  const cover = track.coverPath
   ? `<img src="media://${encodeURIComponent(track.coverPath)}" alt="" draggable="false">`
   : icon('music', 55);

  scroll.innerHTML = `
   <div class="tdp-topbar">
    <div class="tdp-heading" id="tdp-dialog-heading">${escapeHTML(t.heading)}</div>
    <button class="tdp-close" type="button" aria-label="${escapeHTML(t.close)}">
     ${icon('close', 18)}
    </button>
   </div>

   <div class="tdp-hero">
    <div class="tdp-cover">${cover}</div>
    <div class="tdp-hero-meta">
     <div class="tdp-eyebrow">${escapeHTML(t.track)}</div>
     <div class="tdp-track-title">${escapeHTML(track.title || t.unknown)}</div>
     <div class="tdp-track-artist">${escapeHTML(track.artist || t.unknown)}</div>
     <div class="tdp-track-album">${escapeHTML(track.album || '')}</div>
     <div class="tdp-badges">
      ${badges.map((badge, index) => `
       <span class="tdp-badge ${index === badges.length - 1 && badges.length > 1 ? 'tdp-quality' : ''}">
        ${escapeHTML(badge)}
       </span>
      `).join('')}
     </div>
    </div>
   </div>

   ${section(t.musicInfo, 'disc', musicRows)}
   ${section(t.audioInfo, 'audio', audioRows)}
   ${section(t.fileInfo, 'folder', fileRows)}

   <section class="tdp-section">
    <div class="tdp-section-heading">
     ${icon('info')}
     <h3>${escapeHTML(t.story)}</h3>
    </div>
    <div class="tdp-story">
     <div class="tdp-story-description">${escapeHTML(t.storyEmpty)}</div>
     <div class="tdp-story-source">${escapeHTML(t.storySource)}</div>
    </div>
   </section>
  `;

  const folderButton = overlay.querySelector('#tdp-folder-button');
  folderButton.disabled = !track.path;
  overlay.querySelector('#tdp-folder-label').textContent = t.showFolder;

  scroll.scrollTop = 0;
  return true;
 }

 function open(track = null) {
  displayedTrack = track || getTrack();

  if (!render()) {
   console.warn('[TrackDetailsPreview] No track available');
   return;
  }

  const overlay = createOverlay();
  overlay.classList.remove('tdp-visible');

  requestAnimationFrame(() => {
   requestAnimationFrame(() => {
    overlay.classList.add('tdp-visible');
   });
  });
 }

 function close() {
  document.getElementById(OVERLAY_ID)?.classList.remove('tdp-visible');
  displayedTrack = null;
 }

 function init() {
  createStyles();
  createOverlay();

  window.addEventListener('keydown', event => {
   if (event.key !== 'Escape') return;

   const overlay = document.getElementById(OVERLAY_ID);

   if (!overlay?.classList.contains('tdp-visible')) return;

   event.preventDefault();
   event.stopPropagation();
   event.stopImmediatePropagation();

   close();
  }, true);
 }

 window.TrackDetailsPreview = {
  open,
  close,
  render
 };

 if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
 } else {
  init();
 }
})();