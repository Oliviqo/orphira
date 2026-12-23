/**
 * ORPHIRA - LIBRARY VIEW TRANSITIONS
 * Управляет направленным свайп-переходом между главными экранами библиотеки.
 * Snapshot сохраняет реальное положение прокрутки Tracks, Grid и List View.
 */
class LibraryViewTransitionsManager {
  constructor() {
    this.isTransitioning = false;
    this.pendingTransition = null;
    this.transitionId = 0;
    this.viewOrder = ['tracks', 'albums', 'artists', 'folders'];
    this.duration = 280;
    this.distance = 64;
  }

  init() {
    this.content = document.querySelector('.main-content');
    // Keep the tab/sort controls live during transitions; snapshot only the title block.
    this.headerInfo = document.querySelector('.main-header-info');
  }

  async switch(targetView, applyView, sourceViewOverride = null) {
    if (typeof applyView !== 'function') return;
    if (!this.content || !this.headerInfo) this.init();

    if (document.body.classList.contains('no-transitions') || Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      await applyView();
      return;
    }

    if (this.isTransitioning) {
      this.pendingTransition = { targetView, applyView, sourceViewOverride };
      return;
    }

    const sourceView = sourceViewOverride || window.LibraryViews?.currentView || 'tracks';
    if (sourceView === targetView) return;

    this.isTransitioning = true;
    const sourceKey = String(sourceView);
    const targetKey = String(targetView);
    const isFolderTransition = sourceKey === 'folders' || targetKey === 'folders' ||
      sourceKey.startsWith('folder:') || targetKey.startsWith('folder:');
    const direction = isFolderTransition ? 'neutral' : this._getDirection(sourceView, targetView);
    const vector = direction === 'forward' ? -1 : 1;
    const verticalNavigation = sourceKey.startsWith('nav:') && targetKey.startsWith('nav:');
    const exitTransform = verticalNavigation
      ? `translate3d(0,${vector * this.distance}px,0)`
      : `translate3d(${vector * this.distance}px,0,0)`;
    const enterTransform = verticalNavigation
      ? `translate3d(0,${-vector * this.distance * .42}px,0)`
      : `translate3d(${-vector * this.distance * .42}px,0,0)`;
    const transitionDuration = isFolderTransition ? 230 : this.duration;
    const snapshots = [];
    const liveElements = [this.headerInfo, this.content].filter(Boolean);

    try {
      if (isFolderTransition) {
        // Folder browsing uses a neutral fade. Do not clone the folder grid:
        // its nested cards, breadcrumbs and scroll surface depend on live DOM
        // ancestry and can jump when a detached snapshot is appended to body.
        const exitAnimations = liveElements
          .filter(element => typeof element.animate === 'function')
          .map(element => element.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: 105, easing: 'ease-out', fill: 'forwards' }
          ));
        await Promise.all(exitAnimations.map(animation => animation.finished.catch(() => undefined)));
        exitAnimations.forEach(animation => animation.cancel());

        await applyView();
        await this._nextFrame();

        const enterAnimations = liveElements
          .filter(element => typeof element.animate === 'function')
          .map(element => element.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: 185, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'both' }
          ));
        await Promise.all(enterAnimations.map(animation => animation.finished.catch(() => undefined)));
        enterAnimations.forEach(animation => animation.cancel());
      } else {
        // Keep the established directional transition for Tracks / Albums / Artists
        // and playlist navigation. Only these stable surfaces are snapshotted.
        liveElements.forEach((source, index) => {
          const snapshot = this._createSnapshot(source, index === 0 ? 'header' : 'content');
          if (snapshot) snapshots.push(snapshot);
        });

        await applyView();
        await this._nextFrame();
        await this._nextFrame();

        const animations = [];
        snapshots.forEach(snapshot => {
          const animation = snapshot.animate(
            [{ opacity: 1, transform: 'translate3d(0,0,0)' }, { opacity: 0, transform: exitTransform }],
            { duration: transitionDuration, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards' }
          );
          animations.push(animation);
        });

        liveElements.forEach(element => {
          const frames = [{ opacity: .58, transform: enterTransform }, { opacity: 1, transform: 'translate3d(0,0,0)' }];
          animations.push(element.animate(frames, {
            duration: transitionDuration + 30,
            easing: 'cubic-bezier(.16,1,.3,1)',
            fill: 'both'
          }));
        });

        await Promise.all(animations.map(animation => animation.finished.catch(() => undefined)));
        animations.forEach(animation => animation.cancel());
      }
    } catch (error) {
      console.warn('[LibraryViewTransitions] Transition fallback:', error);
      // The target view has already been applied; animation failures must not
      // lock navigation or prevent subsequent clicks.
    } finally {
      snapshots.forEach(snapshot => snapshot.remove());
      this.isTransitioning = false;
    }

    if (this.pendingTransition) {
      const pending = this.pendingTransition;
      this.pendingTransition = null;
      await this.switch(pending.targetView, pending.applyView, pending.sourceViewOverride);
    }
  }

  async switchLayout(applyView) {
    if (typeof applyView !== 'function') return;

    const reduceMotion = document.body.classList.contains('no-transitions') ||
      Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduceMotion) {
      await applyView();
      return;
    }

    const gridView = document.getElementById('library-grid-view');
    if (!gridView) {
      await applyView();
      return;
    }

    // Use Chromium's native View Transition snapshots when available. Electron 44
    // supports this API; the name is scoped to the library viewport so the title,
    // view tabs and sorting controls remain perfectly still above the transition.
    if (typeof document.startViewTransition === 'function') {
      const previousName = gridView.style.viewTransitionName;
      gridView.style.viewTransitionName = 'library-layout-content';
      let transition;
      try {
        transition = document.startViewTransition(async () => {
          await applyView();
        });
        await transition.updateCallbackDone;
        await transition.finished;
        return;
      } catch (error) {
        console.warn('[LibraryViewTransitions] Native layout transition fallback:', error);
        // If Chromium already committed the update, do not render it a second time.
        if (!transition) await applyView();
      } finally {
        gridView.style.viewTransitionName = previousName;
      }
      return;
    }

    // Older runtimes use a small in-place dissolve. No cloned layout or movement:
    // list rows and grid cards can have very different heights and must not compete.
    const originalInlineOpacity = gridView.style.opacity;
    let fadeOut = null;
    let fadeIn = null;
    let didApply = false;
    try {
      fadeOut = gridView.animate(
        [{ opacity: 1 }, { opacity: 0.82 }],
        { duration: 95, easing: 'ease-out', fill: 'forwards' }
      );
      await fadeOut.finished.catch(() => undefined);
      if (typeof fadeOut.commitStyles === 'function') fadeOut.commitStyles();
      else gridView.style.opacity = '0.82';
      fadeOut.cancel();

      await applyView();
      didApply = true;
      await this._nextFrame();

      const liveGrid = document.getElementById('library-grid-view');
      if (!liveGrid?.animate) return;
      fadeIn = liveGrid.animate(
        [{ opacity: 0.82 }, { opacity: 1 }],
        { duration: 175, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' }
      );
      await fadeIn.finished.catch(() => undefined);
    } catch (error) {
      console.warn('[LibraryViewTransitions] Layout animation fallback:', error);
      if (!didApply) await applyView();
    } finally {
      fadeOut?.cancel();
      fadeIn?.cancel();
      const currentGrid = document.getElementById('library-grid-view');
      if (currentGrid) currentGrid.style.opacity = originalInlineOpacity;
    }
  }

  _getDirection(sourceView, targetView) {
    if (String(sourceView).startsWith('folder:') && String(targetView).startsWith('folder:')) {
      const normalize = value => String(value).slice('folder:'.length).replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/$/, '').toLocaleLowerCase();
      const sourcePath = normalize(sourceView);
      const targetPath = normalize(targetView);
      if (!sourcePath) return 'forward';
      if (!targetPath) return 'backward';
      if (targetPath.startsWith(`${sourcePath}/`)) return 'forward';
      if (sourcePath.startsWith(`${targetPath}/`)) return 'backward';
      const sourceDepth = sourcePath.split('/').filter(Boolean).length;
      const targetDepth = targetPath.split('/').filter(Boolean).length;
      return targetDepth >= sourceDepth ? 'forward' : 'backward';
    }
    if (String(sourceView).startsWith('settings:') && String(targetView).startsWith('settings:')) {
      const categories = ['all', 'app', 'appearance', 'animations', 'queue', 'hotkeys', 'karaoke', 'library', 'search', 'tools', 'stats', 'lastfm', 'plugins', 'about'];
      const sourceId = String(sourceView).slice('settings:'.length);
      const targetId = String(targetView).slice('settings:'.length);
      const sourceIndex = categories.indexOf(sourceId);
      const targetIndex = categories.indexOf(targetId);
      if (sourceIndex !== -1 && targetIndex !== -1) return targetIndex >= sourceIndex ? 'forward' : 'backward';
    }

    if (String(sourceView).startsWith('layout:') && String(targetView).startsWith('layout:')) {
      const sourceMode = String(sourceView).split(':').pop();
      const targetMode = String(targetView).split(':').pop();
      if (sourceMode !== targetMode) return targetMode === 'list' ? 'forward' : 'backward';
    }

    if (String(sourceView).startsWith('nav:') && String(targetView).startsWith('nav:')) {
      const navIds = ['library', 'queue', ...(window.state?.playlists || []).map(item => item.id)];
      const sourceId = String(sourceView).slice(4);
      const targetId = String(targetView).slice(4);
      const sourceIndex = navIds.indexOf(sourceId);
      const targetIndex = navIds.indexOf(targetId);
      if (sourceIndex !== -1 && targetIndex !== -1) return targetIndex >= sourceIndex ? 'forward' : 'backward';
    }

    const sourceIndex = this.viewOrder.indexOf(sourceView);
    const targetIndex = this.viewOrder.indexOf(targetView);
    if (sourceIndex === -1 || targetIndex === -1) return 'forward';
    return targetIndex > sourceIndex ? 'forward' : 'backward';
  }

  _createSnapshot(source, kind) {
    if (!source) return null;
    const rect = source.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const snapshot = source.cloneNode(true);
    // Keep IDs so ID-based styles are reproduced exactly; the snapshot is inert
    // and appended after the live app, so live getElementById() results remain first.
    snapshot.inert = true;
    snapshot.classList.remove('library-view-swipe-enter-left', 'library-view-swipe-enter-right', 'library-view-swipe-active');
    snapshot.classList.add('library-view-transition-snapshot', `library-view-transition-${kind}-snapshot`);
    Object.assign(snapshot.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      margin: '0',
      zIndex: '399',
      pointerEvents: 'none',
      overflow: 'hidden',
      transform: 'translate3d(0,0,0)',
      opacity: '1',
      contain: 'paint'
    });
    document.body.appendChild(snapshot);
    this._captureSnapshotScrollState(source, snapshot);
    return snapshot;
  }

  _captureSnapshotScrollState(source, snapshot) {
    const sourceElements = [source, ...source.querySelectorAll('*')];
    const snapshotElements = [snapshot, ...snapshot.querySelectorAll('*')];
    const count = Math.min(sourceElements.length, snapshotElements.length);
    for (let index = 0; index < count; index += 1) {
      const from = sourceElements[index];
      const to = snapshotElements[index];
      if (!from || !to) continue;
      if (from.scrollTop) to.scrollTop = from.scrollTop;
      if (from.scrollLeft) to.scrollLeft = from.scrollLeft;
    }
  }

  _nextFrame() {
    return new Promise(resolve => requestAnimationFrame(() => resolve()));
  }
}

window.LibraryViewTransitions =
 new LibraryViewTransitionsManager();