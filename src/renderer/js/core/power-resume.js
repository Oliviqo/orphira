/**
 * ORPHIRA - POWER RESUME MANAGER
 * Восстанавливает Web Audio и активный media-элемент после сна операционной системы.
 */
class PowerResumeManager {
 constructor() {
 this.wasPlayingBeforeSuspend = false;
 this.suspendedTrackId = null;
 this.suspendedTime = 0;
 this.isRecovering = false;
 }

 init() {
 if (
 !window.api?.events?.onPowerSuspend ||
 !window.api?.events?.onPowerResume
 ) {
 return;
 }

 window.api.events.onPowerSuspend(
 () => this.handleSuspend()
 );

 window.api.events.onPowerResume(
 () => this.handleResume()
 );
 }

 handleSuspend() {
 const engine =
 window.AudioEngine;
 const audio =
 engine?.audioElement;

 this.wasPlayingBeforeSuspend =
 Boolean(
 engine &&
 typeof engine.isActiveAudioPlaying === 'function'
 ? engine.isActiveAudioPlaying()
 : engine?.isPlaying
 );

 this.suspendedTrackId =
 window.state?.currentTrackId ||
 null;

 this.suspendedTime =
 Number(audio?.currentTime) || 0;

 if (
 window.state?.config?.lastState
 ) {
 window.state.config.lastState.currentTime =
 this.suspendedTime;

 window.State?.saveQueueToConfig?.();
 }

 if (engine) {
 engine.pause();
 }
 }

 async handleResume() {
 if (this.isRecovering) {
 return;
 }

 this.isRecovering = true;

 try {
 await this._waitForAudioContext();

 const track =
 this._getSuspendedTrack();

 if (!track || !window.AudioEngine) {
 return;
 }

 const restoreTime =
 Math.max(
 0,
 this.suspendedTime
 );

 await window.AudioEngine.loadTrack(
 track.path,
 false,
 false
 );

 const audio =
 window.AudioEngine.audioElement;

 if (!audio) {
 return;
 }

 await this._restorePosition(
 audio,
 restoreTime
 );

 window.Timeline?.resetTime(
 restoreTime
 );

 window.Timeline?.updateUI(
 restoreTime,
 track.duration || 0
 );

 if (
 window.FullscreenPlayer
 ) {
 window.FullscreenPlayer.syncProgress(
 restoreTime,
 track.duration || 0
 );
 }

 if (this.wasPlayingBeforeSuspend) {
 await this._resumePlaybackWithRetry();
 } else {
 window.AudioEngine.isPlaying = false;
 window.State?.updatePlayButtonUI?.();
 window.MediaSession?.setPlaybackState(
 false
 );
 }

 window.MediaSession?.update(
 track
 );
 } catch (error) {
 console.warn(
 '[PowerResume] Не удалось восстановить аудио после сна:',
 error
 );
 } finally {
 this.isRecovering = false;
 }
 }

 _getSuspendedTrack() {
 const trackId =
 this.suspendedTrackId ||
 window.state?.currentTrackId;

 if (!trackId) {
 return null;
 }

 return (
 window.state?.library?.find(
 track => track.id === trackId
 ) ||
 window.state?.playbackList?.find(
 track => track.id === trackId
 ) ||
 window.state?.queue?.find(
 track => track.id === trackId
 ) ||
 null
 );
 }

 async _waitForAudioContext() {
 const engine =
 window.AudioEngine;

 if (!engine?.audioContext) {
 return;
 }

 const delays = [
 0,
 500,
 1000,
 2000
 ];

 for (const delay of delays) {
 if (delay > 0) {
 await this._delay(delay);
 }

 try {
 if (
 engine.audioContext.state ===
 'suspended'
 ) {
 await engine.audioContext.resume();
 }

 if (
 engine.audioContext.state ===
 'running'
 ) {
 return;
 }
 } catch (error) {
 console.warn(
 '[PowerResume] AudioContext ещё не готов:',
 error
 );
 }
 }
 }

 async _restorePosition(
 audio,
 restoreTime
 ) {
 const applyPosition = () => {
 const duration =
 Number(audio.duration);

 let safeTime =
 restoreTime;

 if (
 Number.isFinite(duration) &&
 duration > 0
 ) {
 safeTime =
 Math.min(
 restoreTime,
 Math.max(
 0,
 duration - 0.05
 )
 );
 }

 try {
 audio.currentTime =
 safeTime;
 } catch (error) {
 console.warn(
 '[PowerResume] Не удалось восстановить позицию:',
 error
 );
 }
 };

 if (audio.readyState >= 1) {
 applyPosition();
 return;
 }

 await new Promise(resolve => {
 const onMetadata = () => {
 applyPosition();
 resolve();
 };

 const timeoutId =
 setTimeout(() => {
 audio.removeEventListener(
 'loadedmetadata',
 onMetadata
 );
 applyPosition();
 resolve();
 }, 3000);

 audio.addEventListener(
 'loadedmetadata',
 () => {
 clearTimeout(timeoutId);
 onMetadata();
 },
 { once: true }
 );
 });
 }

 async _resumePlaybackWithRetry() {
 const engine =
 window.AudioEngine;

 const retryDelays = [
 0,
 500,
 1000,
 2000
 ];

 for (const delay of retryDelays) {
 if (delay > 0) {
 await this._delay(delay);
 }

 try {
 if (
 engine.audioContext?.state ===
 'suspended'
 ) {
 await engine.audioContext.resume();
 }

 await engine.play();

 if (
 typeof engine.isActiveAudioPlaying ===
 'function'
 ? engine.isActiveAudioPlaying()
 : (
 engine.audioElement &&
 !engine.audioElement.paused
 )
 ) {
 window.Timeline?.resetTime(
 Number(
 engine.audioElement.currentTime
 ) || this.suspendedTime
 );

 return;
 }
 } catch (error) {
 console.warn(
 '[PowerResume] Повтор запуска аудио после сна:',
 error
 );
 }
 }

 engine.isPlaying = false;
 window.State?.updatePlayButtonUI?.();
 window.MediaSession?.setPlaybackState(
 false
 );
 }

 _delay(ms) {
 return new Promise(
 resolve => setTimeout(
 resolve,
 ms
 )
 );
 }
}

window.PowerResume =
 new PowerResumeManager();