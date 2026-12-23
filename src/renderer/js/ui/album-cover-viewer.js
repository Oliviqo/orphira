/**
 * COSMIC PLAYER - ALBUM COVER VIEWER
 * Самостоятельный Artwork Viewer внутри workspace.
 *
 * Возможности:
 * - динамический ambient из палитры обложки;
 * - определение нативного разрешения изображения;
 * - защита от бессмысленного растягивания маленьких обложек;
 * - zoom 1x-4x колесом, кнопками и клавиатурой;
 * - двойной клик 1x / 2x;
 * - pan изображения мышью только при увеличении;
 * - Find HD Cover через существующий album cover pipeline;
 * - автоскрытие курсора и управляющего UI;
 * - плавное проявление изображения после decode;
 * - Escape сначала сбрасывает zoom, затем закрывает viewer.
 */
class AlbumCoverViewerManager {
    constructor() {
        this.isOpen = false;
        this.viewerEl = null;
        this.imageEl = null;
        this.closeBtn = null;
        this.toolbarEl = null;
        this.resolutionEl = null;
        this.hdButtonEl = null;
        this.zoomValueEl = null;
        this.currentCoverPath = null;
        this.currentAlbumInfo = null;

        this.currentArtist = null;
        this.artistInfoButtonEl = null;
        this.artistRemoveButtonEl = null;
        this.artistInfoModalEl = null;

        this.contentType = 'album';
        this.naturalWidth = 0;
        this.naturalHeight = 0;
        this.isSmallArtwork = false;
        this.zoom = 1;
        this.minZoom = 1;
        this.maxZoom = 4;
        this.zoomStep = 0.25;
        this.panX = 0;
        this.panY = 0;
        this.isPanning = false;
        this.panStartX = 0;
        this.panStartY = 0;
        this.panOriginX = 0;
        this.panOriginY = 0;
        this.closeTimer = null;
        this.controlsHideTimer = null;
        this.controlsHideDelay = 4000;
        this.loadToken = 0;
        this.paletteToken = 0;
        this.hdSearchToken = 0;
        this.initialized = false;
    }

    init() {
        if (this.initialized) return;

        this.viewerEl = document.getElementById('album-cover-viewer');
        this.imageEl = document.getElementById('album-cover-viewer-image');
        this.closeBtn = document.getElementById('album-cover-viewer-close');

        if (!this.viewerEl || !this.imageEl) return;

        this.initialized = true;

        this._injectInterface();
        this._bindCloseButton();
        this._bindPointerControls();
        this._bindWheelZoom();
        this._bindDoubleClickZoom();
        this._bindKeyboardControls();
        this._bindActivityDetection();
        this._applyTransform();
    }

    _injectInterface() {
        if (!this.viewerEl) return;

        if (!document.getElementById('album-cover-viewer-resolution')) {
            const resolution = document.createElement('div');
            resolution.id = 'album-cover-viewer-resolution';
            resolution.className = 'album-cover-viewer-resolution';
            resolution.textContent = '';
            this.viewerEl.appendChild(resolution);
            this.resolutionEl = resolution;
        } else {
            this.resolutionEl =
                document.getElementById('album-cover-viewer-resolution');
        }

        if (!document.getElementById('album-cover-viewer-toolbar')) {
            const toolbar = document.createElement('div');
            toolbar.id = 'album-cover-viewer-toolbar';
            toolbar.className = 'album-cover-viewer-toolbar';

            const zoomOut = document.createElement('button');
            zoomOut.className = 'album-cover-viewer-action';
            zoomOut.id = 'album-cover-viewer-zoom-out';
            zoomOut.setAttribute('data-i18n-tooltip', 'cover_viewer_zoom_out');
            zoomOut.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                    <circle cx="11" cy="11" r="6"></circle>
                    <path d="M8 11h6"></path>
                    <path d="M16 16l4 4"></path>
                </svg>
            `;

            const resetZoom = document.createElement('button');
            resetZoom.className = 'album-cover-viewer-action album-cover-viewer-reset';
            resetZoom.id = 'album-cover-viewer-reset';
            resetZoom.setAttribute('data-i18n-tooltip', 'cover_viewer_reset_zoom');
            resetZoom.innerHTML = `
                <span class="album-cover-viewer-zoom-value" id="album-cover-viewer-zoom-value">100%</span>
            `;

            const zoomIn = document.createElement('button');
            zoomIn.className = 'album-cover-viewer-action';
            zoomIn.id = 'album-cover-viewer-zoom-in';
            zoomIn.setAttribute('data-i18n-tooltip', 'cover_viewer_zoom_in');
            zoomIn.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                    <circle cx="11" cy="11" r="6"></circle>
                    <path d="M8 11h6"></path>
                    <path d="M11 8v6"></path>
                    <path d="M16 16l4 4"></path>
                </svg>
            `;

            const separator = document.createElement('div');
            separator.className = 'album-cover-viewer-toolbar-separator';

            const hdButton = document.createElement('button');
            hdButton.className =
                'album-cover-viewer-action album-cover-viewer-hd-action';
            hdButton.id = 'album-cover-viewer-find-hd';
            hdButton.setAttribute('data-i18n-tooltip', 'cover_viewer_find_hd');
            hdButton.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="11" cy="11" r="6"></circle>
                    <path d="M16 16l4 4"></path>
                    <path d="M8 11h6"></path>
                    <path d="M11 8v6"></path>
                </svg>
                <span data-i18n="cover_viewer_find_hd">Find HD Cover</span>
            `;

            toolbar.appendChild(zoomOut);
            toolbar.appendChild(resetZoom);
            toolbar.appendChild(zoomIn);
            toolbar.appendChild(separator);
            toolbar.appendChild(hdButton);

            this.viewerEl.appendChild(toolbar);

            this.toolbarEl = toolbar;
            this.hdButtonEl = hdButton;
            this.zoomValueEl =
                resetZoom.querySelector('#album-cover-viewer-zoom-value');

            zoomOut.addEventListener('click', (e) => {
                e.stopPropagation();
                this.setZoom(this.zoom - this.zoomStep);
                this._showControlsTemporarily();
            });

            zoomIn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.setZoom(this.zoom + this.zoomStep);
                this._showControlsTemporarily();
            });

            resetZoom.addEventListener('click', (e) => {
                e.stopPropagation();
                this.resetTransform();
                this._showControlsTemporarily();
            });

            hdButton.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (this.contentType === 'artist') {
                    await this._findArtistArtwork();
                } else {
                    await this._findHdCover();
                }
            });
        } else {
            this.toolbarEl =
                document.getElementById('album-cover-viewer-toolbar');
            this.hdButtonEl =
                document.getElementById('album-cover-viewer-find-hd');
            this.zoomValueEl =
                document.getElementById('album-cover-viewer-zoom-value');
        }

        if (!document.getElementById('album-cover-viewer-artist-remove')) {
            const removeButton = document.createElement('button');

            removeButton.id = 'album-cover-viewer-artist-remove';
            removeButton.className = 'album-cover-viewer-artist-remove hidden';
            removeButton.setAttribute('data-i18n-tooltip', 'artist_artwork_remove');

            removeButton.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 7h16"></path>
                    <path d="M9 7V4h6v3"></path>
                    <path d="M7 7l1 13h8l1-13"></path>
                    <path d="M10 11v5"></path>
                    <path d="M14 11v5"></path>
                </svg>
            `;

            removeButton.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();

                if (this.contentType === 'artist') {
                    await this._removeArtistArtwork();
                } else {
                    await this._removeAlbumCover();
                }
            });

            this.viewerEl.appendChild(removeButton);
            this.artistRemoveButtonEl = removeButton;
        } else {
            this.artistRemoveButtonEl =
                document.getElementById('album-cover-viewer-artist-remove');
        }

        if (!document.getElementById('album-cover-viewer-artist-info')) {
            const infoButton = document.createElement('button');

            infoButton.id = 'album-cover-viewer-artist-info';
            infoButton.className = 'album-cover-viewer-artist-info hidden';
            infoButton.setAttribute('data-i18n-tooltip', 'artist_artwork_info');
            infoButton.textContent = 'ⓘ';

            infoButton.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this._showArtistArtworkInfo();
            });

            this.viewerEl.appendChild(infoButton);
            this.artistInfoButtonEl = infoButton;
        } else {
            this.artistInfoButtonEl =
                document.getElementById('album-cover-viewer-artist-info');
        }

        if (!document.getElementById('album-cover-viewer-artist-info-modal')) {
            const modal = document.createElement('div');

            modal.id = 'album-cover-viewer-artist-info-modal';
            modal.className = 'album-cover-viewer-artist-info-modal hidden';

            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.classList.add('hidden');
                }
            });

            this.viewerEl.appendChild(modal);
            this.artistInfoModalEl = modal;
        } else {
            this.artistInfoModalEl =
                document.getElementById('album-cover-viewer-artist-info-modal');
        }

        if (window.i18n) {
            window.i18n.updateDOM();
        }
    }

    _getAlbumEntityKey(albumInfo) {
        if (!albumInfo) {
            return '';
        }

        if (window.AlbumPlaybackState?.getAlbumSourceId) {
            const sourceId = window.AlbumPlaybackState.getAlbumSourceId(albumInfo);
            if (sourceId) {
                return sourceId;
            }
        }

        const rawKey = String(
            albumInfo.id ||
            albumInfo.key ||
            albumInfo.baseKey ||
            albumInfo.title ||
            ''
        ).trim().toLowerCase();

        return rawKey ? `album:${rawKey}` : '';
    }

    _hasRemovableAlbumCover(albumInfo = this.currentAlbumInfo) {
        if (!albumInfo) {
            return false;
        }

        const tracks = Array.isArray(albumInfo.tracks)
            ? albumInfo.tracks
            : [];

        const libraryById = Array.isArray(window.state?.library)
            ? new Map(
                window.state.library
                    .filter(item => item?.id)
                    .map(item => [item.id, item])
            )
            : null;

        const hasDownloadedOnTrack = tracks.some((track) => {
            const freshTrack =
                (track?.id && libraryById?.get(track.id)) ||
                track;

            if (!freshTrack) {
                return false;
            }

            if (freshTrack.downloadedCoverPath) {
                return true;
            }

            if (
                freshTrack.coverPath &&
                freshTrack.embeddedCoverPath &&
                freshTrack.coverPath !== freshTrack.embeddedCoverPath
            ) {
                return true;
            }

            if (
                freshTrack.coverPath &&
                !freshTrack.embeddedCoverPath &&
                !/[/\\]embedded[/\\]/i.test(String(freshTrack.coverPath))
            ) {
                return true;
            }

            return false;
        });

        if (hasDownloadedOnTrack) {
            return true;
        }

        if (
            albumInfo.coverPath &&
            /[/\\]downloaded[/\\]/i.test(String(albumInfo.coverPath))
        ) {
            return true;
        }

        return false;
    }

    _syncLibraryTrackReferences(updatedLibrary) {
        if (!Array.isArray(updatedLibrary)) {
            return;
        }

        window.state.library = updatedLibrary;

        const freshById = new Map(
            updatedLibrary
                .filter(track => track?.id)
                .map(track => [track.id, track])
        );

        if (Array.isArray(window.state.playbackList)) {
            window.state.playbackList = window.state.playbackList.map(
                track => freshById.get(track?.id) || track
            );
        }

        if (Array.isArray(window.state.playbackShuffledList)) {
            window.state.playbackShuffledList = window.state.playbackShuffledList.map(
                track => freshById.get(track?.id) || track
            );
        }

        if (Array.isArray(window.state.queue)) {
            window.state.queue = window.state.queue.map((track) => {
                const fresh = freshById.get(track?.id);
                if (!fresh) return track;
                return {
                    ...fresh,
                    queueId: track.queueId,
                    played: track.played
                };
            });
        }

        const currentTrack = window.state.currentTrackId
            ? freshById.get(window.state.currentTrackId)
            : null;

        if (currentTrack && window.State?.loadTrackToUI) {
            window.State.loadTrackToUI(currentTrack, false);
        }
    }

    _bindCloseButton() {
        this.closeBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.close();
        });
    }

    _bindPointerControls() {
        if (!this.imageEl) return;

        this.imageEl.addEventListener('pointerdown', (e) => {
            if (!this.isOpen || this.zoom <= 1) return;
            if (e.button !== 0) return;

            e.preventDefault();

            this.isPanning = true;
            this.panStartX = e.clientX;
            this.panStartY = e.clientY;
            this.panOriginX = this.panX;
            this.panOriginY = this.panY;

            this.imageEl.classList.add('is-panning');

            try {
                this.imageEl.setPointerCapture(e.pointerId);
            } catch (err) {}
        });

        this.imageEl.addEventListener('pointermove', (e) => {
            if (!this.isPanning || this.zoom <= 1) return;

            e.preventDefault();

            this.panX =
                this.panOriginX + (e.clientX - this.panStartX);
            this.panY =
                this.panOriginY + (e.clientY - this.panStartY);

            this._clampPan();
            this._applyTransform();
        });

        const stopPan = (e) => {
            if (!this.isPanning) return;

            this.isPanning = false;
            this.imageEl.classList.remove('is-panning');

            try {
                if (
                    e?.pointerId !== undefined &&
                    this.imageEl.hasPointerCapture(e.pointerId)
                ) {
                    this.imageEl.releasePointerCapture(e.pointerId);
                }
            } catch (err) {}
        };

        this.imageEl.addEventListener('pointerup', stopPan);
        this.imageEl.addEventListener('pointercancel', stopPan);
    }

    _bindWheelZoom() {
        if (!this.viewerEl) return;

        this.viewerEl.addEventListener('wheel', (e) => {
            if (!this.isOpen) return;

            e.preventDefault();

            const direction = e.deltaY < 0 ? 1 : -1;
            this.setZoom(
                this.zoom + direction * this.zoomStep
            );

            this._showControlsTemporarily();
        }, { passive: false });
    }

    _bindDoubleClickZoom() {
        if (!this.imageEl) return;

        this.imageEl.addEventListener('dblclick', (e) => {
            e.preventDefault();
            e.stopPropagation();

            if (this.zoom > 1.01) {
                this.resetTransform();
            } else {
                this.setZoom(2);
            }

            this._showControlsTemporarily();
        });
    }

    _bindKeyboardControls() {
        document.addEventListener('keydown', (e) => {
            if (!this.isOpen) return;

            if (
                ['INPUT', 'TEXTAREA'].includes(
                    document.activeElement?.tagName
                )
            ) {
                return;
            }

            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();

                if (
                    this.zoom > 1.01 ||
                    Math.abs(this.panX) > 0.5 ||
                    Math.abs(this.panY) > 0.5
                ) {
                    this.resetTransform();
                    this._showControlsTemporarily();
                } else {
                    this.close();
                }

                return;
            }

            if (
                e.key === '+' ||
                e.key === '=' ||
                e.code === 'NumpadAdd'
            ) {
                e.preventDefault();
                this.setZoom(this.zoom + this.zoomStep);
                this._showControlsTemporarily();
                return;
            }

            if (
                e.key === '-' ||
                e.key === '_' ||
                e.code === 'NumpadSubtract'
            ) {
                e.preventDefault();
                this.setZoom(this.zoom - this.zoomStep);
                this._showControlsTemporarily();
                return;
            }

            if (
                e.key === '0' ||
                e.code === 'Numpad0'
            ) {
                e.preventDefault();
                this.resetTransform();
                this._showControlsTemporarily();
            }
        }, true);
    }

    _bindActivityDetection() {
        if (!this.viewerEl) return;

        const handleActivity = () => {
            if (!this.isOpen) return;
            this._showControlsTemporarily();
        };

        this.viewerEl.addEventListener(
            'mousemove',
            handleActivity
        );

        this.viewerEl.addEventListener(
            'pointerdown',
            handleActivity
        );

        this.viewerEl.addEventListener(
            'wheel',
            handleActivity,
            { passive: true }
        );
    }

    async open(
        coverPath,
        albumInfo = null,
        options = {}
    ) {
        if (!this.initialized) {
            this.init();
        }

        if (
            !this.viewerEl ||
            !this.imageEl
        ) {
            return;
        }

        this.contentType =
            options?.type === 'artist'
                ? 'artist'
                : 'album';

        const allowEmpty =
            this.contentType === 'artist' &&
            options?.allowEmpty === true;

        if (
            !coverPath &&
            !allowEmpty
        ) {
            return;
        }

        if (this.closeTimer) {
            clearTimeout(
                this.closeTimer
            );
            this.closeTimer = null;
        }

        this.currentArtist =
            this.contentType === 'artist'
                ? (
                    options?.artist ||
                    window.ArtistView?.currentArtist ||
                    null
                )
                : null;

        this.currentCoverPath =
            coverPath || null;

        this.currentAlbumInfo =
            this.contentType === 'album'
                ? (
                    albumInfo ||
                    window.AlbumView?.currentAlbumInfo ||
                    null
                )
                : null;

        this.isOpen = true;

        if (this.hdButtonEl) {
            this.hdButtonEl.disabled = false;
            this.hdButtonEl.classList.remove('is-loading');
        }

        if (this.artistRemoveButtonEl) {
            this.artistRemoveButtonEl.disabled = false;
        }

        this._updateContentTypeState();
        this.syncSurfaceContext();
        this.resetTransform();
        this._resetPalette();

        this.viewerEl.classList.remove(
            'viewer-open'
        );
        this.viewerEl.classList.remove(
            'viewer-closing'
        );
        this.viewerEl.classList.add(
            'viewer-opening'
        );
        this.viewerEl.classList.remove(
            'hidden'
        );

        this.viewerEl.classList.toggle(
            'is-loading',
            Boolean(coverPath)
        );

        this.viewerEl.classList.remove(
            'small-artwork'
        );

        if (coverPath) {
            this._setArtworkSource(
                coverPath
            );
        } else {
            this._clearArtworkSource();
        }

        requestAnimationFrame(
            () => {
                requestAnimationFrame(
                    () => {
                        if (
                            !this.isOpen ||
                            !this.viewerEl
                        ) {
                            return;
                        }

                        this.viewerEl.classList.remove(
                            'viewer-opening'
                        );

                        this.viewerEl.classList.add(
                            'viewer-open'
                        );
                    }
                );
            }
        );

        this._showControlsTemporarily();

        if (!coverPath) {
            this.naturalWidth = 0;
            this.naturalHeight = 0;

            if (this.resolutionEl) {
                this.resolutionEl.textContent = '';
            }

            return;
        }

        await Promise.allSettled([
            this._loadArtworkMetadata(
                coverPath
            ),
            this._applyAmbientPalette(
                coverPath
            )
        ]);
    }

    close() {
        if (
            !this.isOpen ||
            !this.viewerEl
        ) {
            return;
        }

        this.isOpen = false;
        this.loadToken++;
        this.paletteToken++;

        this._clearControlsHideTimer();

        this.isPanning = false;
        this.imageEl?.classList.remove('is-panning');

        this.viewerEl.classList.remove('controls-hidden');
        this.viewerEl.classList.remove('viewer-opening');
        this.viewerEl.classList.remove('viewer-open');
        this.viewerEl.classList.add('viewer-closing');

        if (this.closeTimer) {
            clearTimeout(this.closeTimer);
        }

        this.closeTimer = setTimeout(() => {
            if (
                this.isOpen ||
                !this.viewerEl
            ) {
                this.closeTimer = null;
                return;
            }

            this.viewerEl.classList.add('hidden');
            this.viewerEl.classList.remove('viewer-closing');
            this.viewerEl.classList.remove('is-loading');
            this.viewerEl.classList.remove('small-artwork');

            this._clearArtworkSource();
            this._resetPalette();
            this.resetTransform();

            this.currentCoverPath = null;
            this.currentAlbumInfo = null;
            this.currentArtist = null;
            this.artistInfoModalEl?.classList.add('hidden');

            this.viewerEl.style.removeProperty('z-index');
            this.naturalWidth = 0;
            this.naturalHeight = 0;
            this.isSmallArtwork = false;

            if (this.resolutionEl) {
                this.resolutionEl.textContent = '';
            }

            this.closeTimer = null;
        }, 180);
    }

    _applyNativeArtworkGeometry() {
        if (
            !this.imageEl ||
            !this.viewerEl ||
            this.naturalWidth <= 0 ||
            this.naturalHeight <= 0
        ) {
            return;
        }

        const content =
            this.viewerEl.querySelector(
                '.album-cover-viewer-content'
            );

        const contentRect =
            content?.getBoundingClientRect();

        const availableWidth =
            Math.max(
                220,
                (contentRect?.width || window.innerWidth) - 24
            );

        const availableHeight =
            Math.max(
                220,
                (contentRect?.height || window.innerHeight) - 24
            );

        const nativeWidth =
            this.naturalWidth;

        const nativeHeight =
            this.naturalHeight;

        const scale =
            Math.min(
                1,
                760 / nativeWidth,
                760 / nativeHeight,
                availableWidth / nativeWidth,
                availableHeight / nativeHeight
            );

        const displayWidth =
            Math.max(
                1,
                Math.round(
                    nativeWidth * scale
                )
            );

        const displayHeight =
            Math.max(
                1,
                Math.round(
                    nativeHeight * scale
                )
            );

        this.imageEl.style.width =
            `${displayWidth}px`;

        this.imageEl.style.height =
            `${displayHeight}px`;

        this.imageEl.style.aspectRatio =
            `${nativeWidth} / ${nativeHeight}`;
    }

    _setArtworkSource(coverPath) {
        if (
            !this.viewerEl ||
            !this.imageEl ||
            !coverPath
        ) {
            return;
        }

        const mediaUrl =
            `media://${encodeURIComponent(coverPath)}`;

        this.viewerEl.style.setProperty(
            '--cover-viewer-image',
            `url("${mediaUrl}")`
        );

        this.imageEl.removeAttribute(
            'src'
        );

        this.imageEl.src =
            mediaUrl;
    }

    _clearArtworkSource() {
        if (
            !this.viewerEl ||
            !this.imageEl
        ) {
            return;
        }

        this.viewerEl.style.removeProperty(
            '--cover-viewer-image'
        );

        this.imageEl.removeAttribute(
            'src'
        );

        this.imageEl.style.width = '';
        this.imageEl.style.height = '';
        this.imageEl.style.aspectRatio = '';

        this.imageEl.style.removeProperty(
            '--cover-viewer-native-max'
        );

        this.imageEl.style.removeProperty(
            '--cover-viewer-artwork-ratio'
        );
    }

    async _loadArtworkMetadata(coverPath) {
        const requestToken =
            ++this.loadToken;

        const mediaUrl =
            `media://${encodeURIComponent(coverPath)}`;

        try {
            if (
                this.imageEl.src !==
                mediaUrl
            ) {
                this.imageEl.src =
                    mediaUrl;
            }

            if (
                this.imageEl.complete &&
                this.imageEl.naturalWidth > 0
            ) {
                if (
                    typeof this.imageEl.decode ===
                    'function'
                ) {
                    try {
                        await this.imageEl.decode();
                    } catch (error) {
                        if (
                            !this.imageEl.complete ||
                            this.imageEl.naturalWidth <= 0
                        ) {
                            throw error;
                        }
                    }
                }
            } else {
                await new Promise(
                    (resolve, reject) => {
                        const handleLoad = () => {
                            cleanup();
                            resolve();
                        };

                        const handleError = () => {
                            cleanup();
                            reject(
                                new Error(
                                    'Artwork image load failed'
                                )
                            );
                        };

                        const cleanup = () => {
                            this.imageEl.removeEventListener(
                                'load',
                                handleLoad
                            );

                            this.imageEl.removeEventListener(
                                'error',
                                handleError
                            );
                        };

                        this.imageEl.addEventListener(
                            'load',
                            handleLoad,
                            { once: true }
                        );

                        this.imageEl.addEventListener(
                            'error',
                            handleError,
                            { once: true }
                        );
                    }
                );
            }

            if (
                requestToken !==
                this.loadToken ||
                !this.isOpen ||
                this.currentCoverPath !==
                coverPath
            ) {
                return;
            }

            this.naturalWidth =
                this.imageEl.naturalWidth || 0;

            this.naturalHeight =
                this.imageEl.naturalHeight || 0;

            if (
                this.naturalWidth <= 0 ||
                this.naturalHeight <= 0
            ) {
                throw new Error(
                    'Artwork has invalid natural dimensions'
                );
            }

            this.isSmallArtwork =
                this.naturalWidth < 700 ||
                this.naturalHeight < 700;

            if (this.resolutionEl) {
                const resolution =
                    `${this.naturalWidth} × ${this.naturalHeight}`;

                const suffix =
                    this.isSmallArtwork
                        ? (
                            window.i18n?.t(
                                'cover_viewer_low_resolution'
                            ) ||
                            'Low resolution'
                        )
                        : '';

                this.resolutionEl.textContent =
                    suffix
                        ? `${resolution} · ${suffix}`
                        : resolution;
            }

            const maxNativeCssSize =
                Math.max(
                    220,
                    Math.min(
                        760,
                        this.naturalWidth,
                        this.naturalHeight
                    )
                );

            this.imageEl.style.setProperty(
                '--cover-viewer-native-max',
                `${maxNativeCssSize}px`
            );

            this._applyNativeArtworkGeometry();

            if (this.viewerEl) {
                this.viewerEl.classList.toggle(
                    'small-artwork',
                    this.isSmallArtwork
                );

                this.viewerEl.classList.remove(
                    'is-loading'
                );
            }

            this._updateHdActionState();
        } catch (error) {
            if (
                requestToken !==
                this.loadToken ||
                !this.isOpen
            ) {
                return;
            }

            this.naturalWidth = 0;
            this.naturalHeight = 0;

            if (this.resolutionEl) {
                this.resolutionEl.textContent =
                    window.i18n?.t(
                        'cover_viewer_resolution_unknown'
                    ) ||
                    'Resolution unknown';
            }

            this.viewerEl?.classList.remove(
                'is-loading'
            );
        }
    }

    async _applyAmbientPalette(coverPath) {
        if (
            !window.CoverColor ||
            !this.viewerEl
        ) {
            return;
        }

        const requestToken = ++this.paletteToken;
        const mediaUrl =
            `media://${encodeURIComponent(coverPath)}`;

        const palette =
            await window.CoverColor.extractPalette(mediaUrl);

        if (
            requestToken !== this.paletteToken ||
            !this.isOpen ||
            this.currentCoverPath !== coverPath ||
            !palette ||
            !this.viewerEl
        ) {
            return;
        }

        this.viewerEl.style.setProperty(
            '--cover-viewer-dominant-rgb',
            palette.dominantRgb
        );

        this.viewerEl.style.setProperty(
            '--cover-viewer-accent',
            palette.accent
        );

        this.viewerEl.style.setProperty(
            '--cover-viewer-accent-rgb',
            palette.accentRgb
        );

        this.viewerEl.style.setProperty(
            '--cover-viewer-ambient-rgb',
            palette.ambientRgb
        );

        this.viewerEl.classList.add(
            'has-cover-palette'
        );
    }

    _resetPalette() {
        if (!this.viewerEl) return;

        this.viewerEl.classList.remove(
            'has-cover-palette'
        );

        this.viewerEl.style.removeProperty(
            '--cover-viewer-dominant-rgb'
        );

        this.viewerEl.style.removeProperty(
            '--cover-viewer-accent'
        );

        this.viewerEl.style.removeProperty(
            '--cover-viewer-accent-rgb'
        );

        this.viewerEl.style.removeProperty(
            '--cover-viewer-ambient-rgb'
        );
    }

    setZoom(value) {
        const nextZoom =
            Math.max(
                this.minZoom,
                Math.min(
                    this.maxZoom,
                    Number(value) || 1
                )
            );

        this.zoom =
            Math.round(nextZoom * 100) / 100;

        if (this.zoom <= 1) {
            this.zoom = 1;
            this.panX = 0;
            this.panY = 0;
            this.isPanning = false;
        }

        this._clampPan();
        this._applyTransform();
    }

    resetTransform() {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.isPanning = false;

        if (this.imageEl) {
            this.imageEl.classList.remove('is-panning');
        }

        this._applyTransform();
    }

    _clampPan() {
        if (
            !this.imageEl ||
            this.zoom <= 1
        ) {
            this.panX = 0;
            this.panY = 0;
            return;
        }

        const rect =
            this.imageEl.getBoundingClientRect();

        const unscaledWidth =
            rect.width / this.zoom;

        const unscaledHeight =
            rect.height / this.zoom;

        const overflowX =
            Math.max(
                0,
                (unscaledWidth * this.zoom - unscaledWidth) / 2
            );

        const overflowY =
            Math.max(
                0,
                (unscaledHeight * this.zoom - unscaledHeight) / 2
            );

        this.panX =
            Math.max(
                -overflowX,
                Math.min(overflowX, this.panX)
            );

        this.panY =
            Math.max(
                -overflowY,
                Math.min(overflowY, this.panY)
            );
    }

_applyTransform() {
    if (!this.imageEl) {
        return;
    }
    const hasTransform =
        this.zoom > 1 ||
        Math.abs(this.panX) > 0.01 ||
        Math.abs(this.panY) > 0.01;
    if (hasTransform) {
        this.imageEl.style.transform =
            `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
    } else {
        this.imageEl.style.removeProperty(
            'transform'
        );
    }
    this.imageEl.classList.toggle(
        'is-zoomed',
        this.zoom > 1
    );
    if (this.zoomValueEl) {
        this.zoomValueEl.textContent =
            `${Math.round(this.zoom * 100)}%`;
    }
}

    async _removeAlbumCover() {
        if (
            !this.isOpen ||
            this.contentType !== 'album' ||
            !this.currentAlbumInfo ||
            !window.api?.db?.clearCacheSelective
        ) {
            return;
        }

        const targetAlbum = this.currentAlbumInfo;
        const targetAlbumKey = this._getAlbumEntityKey(targetAlbum);
        const albumTracks = Array.isArray(targetAlbum.tracks)
            ? targetAlbum.tracks
            : [];
        const trackIds = albumTracks
            .map(track => track?.id)
            .filter(Boolean);

        if (trackIds.length === 0) {
            return;
        }

        if (this.artistRemoveButtonEl) {
            this.artistRemoveButtonEl.disabled = true;
        }

        try {
            const removed = await window.api.db.clearCacheSelective({
                covers: true,
                trackIds
            });

            if (!removed) {
                if (window.Toast) {
                    window.Toast.warn(
                        window.i18n?.t('album_cover_remove_failed') ||
                        'Could not remove album cover'
                    );
                }
                return;
            }

            const updatedLibrary = await window.api.db.getLibrary();
            if (Array.isArray(updatedLibrary)) {
                this._syncLibraryTrackReferences(updatedLibrary);
            }

            const refreshedRelease = window.AlbumIdentity?.findReleaseByTrackId(
                window.state.library,
                trackIds[0]
            ) || null;

            const updatedTargetTracks = albumTracks.map((track) => {
                const fresh = window.state.library.find(item => item?.id === track?.id);
                return fresh || {
                    ...track,
                    downloadedCoverPath: null,
                    coverPath: track?.embeddedCoverPath || null
                };
            });

            const fallbackPath = refreshedRelease
                ? (refreshedRelease.coverPath || null)
                : (updatedTargetTracks.find(t => t?.coverPath)?.coverPath || null);

            targetAlbum.tracks = refreshedRelease
                ? [...refreshedRelease.tracks]
                : updatedTargetTracks;
            targetAlbum.coverPath = fallbackPath;

            const currentOpenAlbumKey = this._getAlbumEntityKey(
                window.AlbumView?.currentAlbumInfo
            );

            if (
                window.AlbumView?.currentAlbumInfo &&
                targetAlbumKey &&
                currentOpenAlbumKey === targetAlbumKey
            ) {
                window.AlbumView.currentAlbumInfo = refreshedRelease || targetAlbum;
                window.AlbumView.currentAlbumTracks = [
                    ...(window.AlbumView.currentAlbumInfo.tracks || [])
                ];

                window.AlbumView.renderLeftMeta(
                    window.AlbumView.currentAlbumInfo
                );

                if (typeof window.AlbumView._applyAlbumPalette === 'function') {
                    await window.AlbumView._applyAlbumPalette(
                        window.AlbumView.currentAlbumInfo
                    );
                }
            }

            if (window.ArtistView?.currentArtist && window.ArtistIdentity) {
                const refreshedArtist = window.ArtistIdentity.findById(
                    window.ArtistView.currentArtist.id
                );
                if (refreshedArtist) {
                    window.ArtistView.currentArtist = refreshedArtist;
                    window.ArtistView.render();
                    if (typeof window.ArtistView._applyArtistPalette === 'function') {
                        await window.ArtistView._applyArtistPalette(refreshedArtist);
                    }
                }
            }

            if (window.LibraryViews?.currentView === 'albums') {
                window.LibraryViews.renderGrid('albums');
            } else if (window.LibraryViews?.currentView === 'artists') {
                window.LibraryViews.renderGrid('artists');
            }

            const viewerAlbumKey = this._getAlbumEntityKey(this.currentAlbumInfo);
            if (
                !this.isOpen ||
                this.contentType !== 'album' ||
                viewerAlbumKey !== targetAlbumKey
            ) {
                return;
            }

            this.currentAlbumInfo = refreshedRelease || targetAlbum;
            this.currentCoverPath = fallbackPath;

            this.resetTransform();
            this._resetPalette();

            if (fallbackPath) {
                this.viewerEl.classList.add('is-loading');
                this._setArtworkSource(fallbackPath);

                await Promise.allSettled([
                    this._loadArtworkMetadata(fallbackPath),
                    this._applyAmbientPalette(fallbackPath)
                ]);
            } else {
                this.loadToken++;
                this.paletteToken++;

                this._clearArtworkSource();
                this.viewerEl.classList.remove('is-loading');
                this.viewerEl.classList.remove('small-artwork');

                this.naturalWidth = 0;
                this.naturalHeight = 0;

                if (this.resolutionEl) {
                    this.resolutionEl.textContent = '';
                }
            }

            this._updateContentTypeState();

            if (window.Toast) {
                window.Toast.success(
                    window.i18n?.t('album_cover_removed') ||
                    'Album cover removed'
                );
            }
        } finally {
            if (this.artistRemoveButtonEl) {
                this.artistRemoveButtonEl.disabled = false;
            }
            this._showControlsTemporarily();
        }
    }

    async _removeArtistArtwork() {
        if (
            !this.isOpen ||
            this.contentType !== 'artist' ||
            !this.currentArtist?.id ||
            !this.currentArtist?.artistArtworkPath ||
            !window.api?.artistArtwork?.remove
        ) {
            return;
        }

        const targetArtistId = this.currentArtist.id;

        if (this.artistRemoveButtonEl) {
            this.artistRemoveButtonEl.disabled = true;
        }

        try {
            const result = await window.api.artistArtwork.remove(
                targetArtistId
            );

            if (!result?.success) {
                if (window.Toast) {
                    window.Toast.warn(
                        window.i18n?.t('artist_artwork_remove_failed') ||
                        'Could not remove artist image'
                    );
                }
                return;
            }

            let refreshedArtist = null;

            if (window.ArtistIdentity) {
                window.ArtistIdentity.clearArtistArtwork(targetArtistId);
                refreshedArtist = window.ArtistIdentity.findById(targetArtistId);

                if (
                    refreshedArtist &&
                    window.ArtistView?.currentArtist?.id === targetArtistId
                ) {
                    window.ArtistView.currentArtist = refreshedArtist;
                    window.ArtistView.renderLeftPanel();
                    await window.ArtistView._applyArtistPalette(refreshedArtist);
                }
            } else if (this.currentArtist?.id === targetArtistId) {
                this.currentArtist.artistArtworkPath = null;
                this.currentArtist.artistArtworkMetadata = null;
                this.currentArtist.coverPath =
                    this.currentArtist.fallbackCoverPath || null;
                refreshedArtist = this.currentArtist;
            }

            if (window.LibraryViews?.currentView === 'artists') {
                window.LibraryViews.renderGrid('artists');
            }

            if (
                !this.isOpen ||
                this.contentType !== 'artist' ||
                this.currentArtist?.id !== targetArtistId
            ) {
                return;
            }

            if (refreshedArtist) {
                this.currentArtist = refreshedArtist;
            }

            const fallbackPath = this.currentArtist?.coverPath || null;
            this.currentCoverPath = fallbackPath;

            this.resetTransform();
            this._resetPalette();

            if (fallbackPath) {
                this.viewerEl.classList.add('is-loading');
                this._setArtworkSource(fallbackPath);

                await Promise.allSettled([
                    this._loadArtworkMetadata(fallbackPath),
                    this._applyAmbientPalette(fallbackPath)
                ]);
            } else {
                this.loadToken++;
                this.paletteToken++;

                this._clearArtworkSource();
                this.viewerEl.classList.remove('is-loading');
                this.viewerEl.classList.remove('small-artwork');

                this.naturalWidth = 0;
                this.naturalHeight = 0;

                if (this.resolutionEl) {
                    this.resolutionEl.textContent = '';
                }
            }

            this._updateContentTypeState();

            if (window.Toast) {
                window.Toast.success(
                    window.i18n?.t('artist_artwork_removed') ||
                    'Artist image removed'
                );
            }
        } finally {
            if (this.artistRemoveButtonEl) {
                this.artistRemoveButtonEl.disabled = false;
            }
            this._showControlsTemporarily();
        }
    }

    async _findArtistArtwork() {
        if (
            !this.isOpen ||
            this.contentType !== 'artist' ||
            !this.currentArtist ||
            !window.ArtistArtworkPicker
        ) {
            return;
        }

        this._showControls();

        await window.ArtistArtworkPicker.open(
            this.currentArtist,
            this
        );
    }

    async applySelectedArtistArtwork(artwork) {
        if (
            !artwork?.filePath ||
            !this.currentArtist
        ) {
            return;
        }

        const targetArtistId = artwork.artistKey || this.currentArtist.id;
        let refreshedArtist = null;

        if (window.ArtistIdentity) {
            window.ArtistIdentity.setArtistArtwork(
                targetArtistId,
                artwork
            );

            refreshedArtist = window.ArtistIdentity.findById(targetArtistId);
        } else if (this.currentArtist.id === targetArtistId) {
            this.currentArtist.artistArtworkPath = artwork.filePath;
            this.currentArtist.artistArtworkMetadata = artwork;
            this.currentArtist.coverPath = artwork.filePath;
            refreshedArtist = this.currentArtist;
        }

        if (
            refreshedArtist &&
            window.ArtistView?.currentArtist?.id === targetArtistId
        ) {
            window.ArtistView.currentArtist = refreshedArtist;
            window.ArtistView.renderLeftPanel();
            await window.ArtistView._applyArtistPalette(refreshedArtist);
        }

        if (window.LibraryViews?.currentView === 'artists') {
            window.LibraryViews.renderGrid('artists');
        }

        if (
            !this.isOpen ||
            this.contentType !== 'artist' ||
            this.currentArtist?.id !== targetArtistId
        ) {
            return;
        }

        if (refreshedArtist) {
            this.currentArtist = refreshedArtist;
        }

        this.currentCoverPath = artwork.filePath;

        this.resetTransform();
        this._resetPalette();

        this.viewerEl.classList.add('is-loading');
        this.viewerEl.classList.remove('small-artwork');

        this._setArtworkSource(artwork.filePath);
        this._updateContentTypeState();

        await Promise.allSettled([
            this._loadArtworkMetadata(artwork.filePath),
            this._applyAmbientPalette(artwork.filePath)
        ]);

        window.Toast?.success(
            window.i18n?.t('artist_artwork_found') ||
            'Artist image downloaded'
        );

        this._showControlsTemporarily();
    }

    _showArtistArtworkInfo() {
        const metadataToText = (value) => {
            const raw = String(value || '');
            if (!raw) {
                return '';
            }

            const parser = new DOMParser();
            const documentValue = parser.parseFromString(raw, 'text/html');

            return String(
                documentValue.body?.textContent || raw
            )
                .replace(/\s+/g, ' ')
                .trim();
        };

        const metadata = this.currentArtist?.artistArtworkMetadata;

        if (!metadata || !this.artistInfoModalEl) {
            return;
        }

        const commons = metadata.commons || {};

        const unknown =
            window.i18n?.t('artist_artwork_unknown') ||
            'Not provided';

        const title =
            window.i18n?.t('artist_artwork_info_title') ||
            'Image information';

        const sourceLabel =
            window.i18n?.t('artist_artwork_source') ||
            'Source';

        const authorLabel =
            window.i18n?.t('artist_artwork_author') ||
            'Author / credit';

        const licenseLabel =
            window.i18n?.t('artist_artwork_license') ||
            'License';

        const fileLabel =
            window.i18n?.t('artist_artwork_file') ||
            'File';

        const openSourceLabel =
            window.i18n?.t('artist_artwork_open_source') ||
            'Open image page';

        const openLicenseLabel =
            window.i18n?.t('artist_artwork_open_license') ||
            'Open license';

        const author =
            metadataToText(
                commons.attribution ||
                commons.credit ||
                commons.artist
            ) || unknown;

        const license =
            metadataToText(
                commons.licenseShortName ||
                commons.usageTerms ||
                commons.license
            ) || unknown;

        const rows = [
            {
                label: sourceLabel,
                value: commons.provider || 'Wikimedia Commons'
            },
            {
                label: fileLabel,
                value: metadata.filePath || unknown,
                filePath: metadata.filePath || null
            },
            {
                label: authorLabel,
                value: author
            },
            {
                label: licenseLabel,
                value: license
            }
        ];

        this.artistInfoModalEl.innerHTML = '';

        const card = document.createElement('div');
        card.className = 'album-cover-viewer-artist-info-card';

        const heading = document.createElement('div');
        heading.className = 'album-cover-viewer-artist-info-title';
        heading.textContent = title;

        card.appendChild(heading);

        rows.forEach((row) => {
            const item = document.createElement('div');
            item.className = 'album-cover-viewer-artist-info-row';

            const label = document.createElement('div');
            label.className = 'album-cover-viewer-artist-info-label';
            label.textContent = row.label;

            const value = document.createElement('div');
            value.className = 'album-cover-viewer-artist-info-value';

            if (row.filePath) {
                const fileButton = document.createElement('button');
                fileButton.className = 'album-cover-viewer-artist-file-link';
                fileButton.textContent = String(row.value);
                fileButton.setAttribute(
                    'data-i18n-tooltip',
                    'artist_artwork_show_file'
                );

                fileButton.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    window.api?.os?.showItem?.(row.filePath);
                });

                value.appendChild(fileButton);
            } else {
                value.textContent = String(row.value);
            }

            item.appendChild(label);
            item.appendChild(value);
            card.appendChild(item);
        });

        const actions = document.createElement('div');
        actions.className = 'album-cover-viewer-artist-info-actions';

        if (commons.pageUrl) {
            const sourceButton = document.createElement('button');
            sourceButton.className = 'album-cover-viewer-artist-info-link';
            sourceButton.textContent = openSourceLabel;

            sourceButton.addEventListener('click', () => {
                window.api?.os?.openExternal?.(commons.pageUrl);
            });

            actions.appendChild(sourceButton);
        }

        if (commons.licenseUrl) {
            const licenseButton = document.createElement('button');
            licenseButton.className = 'album-cover-viewer-artist-info-link';
            licenseButton.textContent = openLicenseLabel;

            licenseButton.addEventListener('click', () => {
                window.api?.os?.openExternal?.(commons.licenseUrl);
            });

            actions.appendChild(licenseButton);
        }

        card.appendChild(actions);
        this.artistInfoModalEl.appendChild(card);
        this.artistInfoModalEl.classList.remove('hidden');
    }

    async _findHdCover() {
        if (
            !this.isOpen ||
            !window.api?.batch?.downloadAlbumCover
        ) {
            return;
        }

        const targetAlbum =
            this.currentAlbumInfo ||
            window.AlbumView?.currentAlbumInfo;

        const targetAlbumKey =
            this._getAlbumEntityKey(targetAlbum);

        const albumTracks =
            Array.isArray(targetAlbum?.tracks)
                ? targetAlbum.tracks
                : (
                    Array.isArray(window.AlbumView?.currentAlbumTracks)
                        ? window.AlbumView.currentAlbumTracks
                        : []
                );

        const trackIds =
            albumTracks
                .map(track => track?.id)
                .filter(Boolean);

        if (trackIds.length === 0) return;

        const searchToken = ++this.hdSearchToken;

        if (this.hdButtonEl) {
            this.hdButtonEl.disabled = true;
            this.hdButtonEl.classList.add('is-loading');
        }

        this._showControls();

        try {
            const result =
                await window.api.batch.downloadAlbumCover(
                    trackIds
                );

            if (
                !result?.success ||
                !result.coverPath
            ) {
                if (window.Toast) {
                    window.Toast.warn(
                        window.i18n?.t('album_cover_not_found') ||
                        'No suitable cover found'
                    );
                }

                return;
            }

            if (Array.isArray(result.updatedLibrary)) {
                window.state.library = result.updatedLibrary;
            }

            const updatedTargetTracks = albumTracks.map((track) => {
                const updatedTrack = window.state.library.find(
                    item => item.id === track.id
                );

                return updatedTrack || {
                    ...track,
                    downloadedCoverPath: result.coverPath,
                    coverPath: result.coverPath
                };
            });

            if (targetAlbum) {
                targetAlbum.tracks = [...updatedTargetTracks];
                targetAlbum.coverPath = result.coverPath;
            }

            const currentOpenAlbumKey = this._getAlbumEntityKey(
                window.AlbumView?.currentAlbumInfo
            );

            if (
                window.AlbumView?.currentAlbumInfo &&
                targetAlbumKey &&
                currentOpenAlbumKey === targetAlbumKey
            ) {
                window.AlbumView.currentAlbumTracks = [...updatedTargetTracks];
                window.AlbumView.currentAlbumInfo.tracks = [...updatedTargetTracks];
                window.AlbumView.currentAlbumInfo.coverPath = result.coverPath;

                window.AlbumView.renderLeftMeta(
                    window.AlbumView.currentAlbumInfo
                );

                if (typeof window.AlbumView._applyAlbumPalette === 'function') {
                    await window.AlbumView._applyAlbumPalette(
                        window.AlbumView.currentAlbumInfo
                    );
                }
            }

            if (window.LibraryViews?.currentView === 'albums') {
                window.LibraryViews.renderGrid('albums');
            }

            const viewerAlbumKey = this._getAlbumEntityKey(this.currentAlbumInfo);
            const isTargetAlbumStillInViewer = Boolean(
                this.isOpen &&
                this.contentType === 'album' &&
                targetAlbumKey &&
                viewerAlbumKey === targetAlbumKey
            );

            if (isTargetAlbumStillInViewer) {
                if (
                    window.AlbumView?.currentAlbumInfo &&
                    currentOpenAlbumKey === targetAlbumKey
                ) {
                    this.currentAlbumInfo = window.AlbumView.currentAlbumInfo;
                } else if (targetAlbum) {
                    this.currentAlbumInfo = targetAlbum;
                }

                this.currentCoverPath = result.coverPath;

                this.resetTransform();
                this._resetPalette();

                this.viewerEl.classList.add('is-loading');
                this.viewerEl.classList.remove('small-artwork');

                this._setArtworkSource(result.coverPath);
                this._updateContentTypeState();

                await Promise.allSettled([
                    this._loadArtworkMetadata(result.coverPath),
                    this._applyAmbientPalette(result.coverPath)
                ]);
            }

            if (window.Toast) {
                window.Toast.success(
                    window.i18n?.t('album_cover_found') ||
                    'Album cover downloaded'
                );
            }
        } finally {
            if (searchToken === this.hdSearchToken && this.hdButtonEl) {
                this.hdButtonEl.disabled = false;
                this.hdButtonEl.classList.remove('is-loading');
                this._updateHdActionState();
            }

            if (this.isOpen) {
                this._showControlsTemporarily();
            }
        }
    }

    _updateContentTypeState() {
        if (!this.viewerEl) {
            return;
        }

        const isArtist =
            this.contentType === 'artist';

        const hasDownloadedArtistArtwork =
            Boolean(
                isArtist &&
                this.currentArtist?.artistArtworkPath
            );

        const hasRemovableAlbumCover =
            Boolean(
                !isArtist &&
                this._hasRemovableAlbumCover(this.currentAlbumInfo)
            );

        this.viewerEl.classList.toggle(
            'artist-artwork-mode',
            isArtist
        );

        if (this.hdButtonEl) {
            this.hdButtonEl.classList.remove('hidden');

            if (isArtist) {
                this.hdButtonEl.setAttribute(
                    'data-i18n-tooltip',
                    'artist_find_artwork'
                );

                this.hdButtonEl
                    .querySelector('span')
                    ?.setAttribute(
                        'data-i18n',
                        'artist_find_artwork'
                    );

                const label =
                    this.hdButtonEl.querySelector('span');

                if (label) {
                    label.textContent =
                        window.i18n?.t('artist_find_artwork') ||
                        'Find Artist Image';
                }
            } else {
                this.hdButtonEl.setAttribute(
                    'data-i18n-tooltip',
                    'cover_viewer_find_hd'
                );

                this.hdButtonEl
                    .querySelector('span')
                    ?.setAttribute(
                        'data-i18n',
                        'cover_viewer_find_hd'
                    );

                const label =
                    this.hdButtonEl.querySelector('span');

                if (label) {
                    label.textContent =
                        window.i18n?.t('cover_viewer_find_hd') ||
                        'Find HD Cover';
                }
            }
        }

        if (this.artistRemoveButtonEl) {
            this.artistRemoveButtonEl.setAttribute(
                'data-i18n-tooltip',
                isArtist
                    ? 'artist_artwork_remove'
                    : 'album_cover_remove'
            );

            this.artistRemoveButtonEl.classList.toggle(
                'hidden',
                isArtist
                    ? !hasDownloadedArtistArtwork
                    : !hasRemovableAlbumCover
            );
        }

        this.artistInfoButtonEl?.classList.toggle(
            'hidden',
            !hasDownloadedArtistArtwork
        );
    }

    _updateHdActionState() {
        if (!this.hdButtonEl) return;

        this.hdButtonEl.classList.toggle(
            'recommended',
            this.isSmallArtwork
        );
    }

    syncSurfaceContext() {
        if (!this.viewerEl) {
            this.viewerEl =
                document.getElementById(
                    'album-cover-viewer'
                );
        }

        if (!this.viewerEl) {
            return;
        }

        this.viewerEl.style.removeProperty(
            'z-index'
        );
    }

    _showControls() {
        if (!this.viewerEl) return;

        this.viewerEl.classList.remove(
            'controls-hidden'
        );
    }

    _showControlsTemporarily() {
        if (
            !this.isOpen ||
            !this.viewerEl
        ) {
            return;
        }

        this._showControls();
        this._clearControlsHideTimer();

        this.controlsHideTimer =
            setTimeout(() => {
                if (
                    this.isOpen &&
                    !this.isPanning &&
                    this.viewerEl
                ) {
                    this.viewerEl.classList.add(
                        'controls-hidden'
                    );
                }
            }, this.controlsHideDelay);
    }

    _clearControlsHideTimer() {
        if (this.controlsHideTimer) {
            clearTimeout(this.controlsHideTimer);
            this.controlsHideTimer = null;
        }
    }
}

window.AlbumCoverViewer =
    new AlbumCoverViewerManager();

document.addEventListener(
    'DOMContentLoaded',
    () => {
        window.AlbumCoverViewer.init();
    }
);