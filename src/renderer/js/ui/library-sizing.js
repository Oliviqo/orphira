/**
 * ORPHIRA - LIBRARY SIZING MANAGER
 * Единая точка управления геометрией Library List и Grid.
 */
class LibrarySizingManager {
 constructor() {
 this.listMin = 28;
 this.listMax = 128;
 this.listDefault = 45;

 this.gridMin = 120;
 this.gridMax = 720;
 this.gridDefault = 240;

 this.defaultArtworkColumnWidth = 44;
 this.defaultArtworkSize = 34;
 }

 normalizeListSize(value) {
 const numericValue =
 Number(value);

 if (!Number.isFinite(numericValue)) {
 return this.listDefault;
 }

 return Math.max(
 this.listMin,
 Math.min(
 this.listMax,
 Math.round(numericValue)
 )
 );
 }

 normalizeGridSize(value) {
 const numericValue =
 Number(value);

 if (!Number.isFinite(numericValue)) {
 return this.gridDefault;
 }

 return Math.max(
 this.gridMin,
 Math.min(
 this.gridMax,
 Math.round(numericValue)
 )
 );
 }

 getListSize(config = window.state?.config) {
 return this.normalizeListSize(
 config?.libraryListItemSize
 );
 }

 getGridSize(config = window.state?.config) {
 return this.normalizeGridSize(
 config?.libraryGridItemMinWidth
 );
 }

 _getListGeometry(rowHeight) {
 const scale =
 rowHeight /
 this.listDefault;

 const indexColumnWidth =
 rowHeight;

 const artworkSize =
 Math.max(
 24,
 Math.round(
 this.defaultArtworkSize *
 scale
 )
 );

 const scaledArtworkColumnWidth =
 Math.round(
 this.defaultArtworkColumnWidth *
 scale
 );

 const artworkColumnWidth =
 Math.max(
 artworkSize,
 scaledArtworkColumnWidth
 );

 return {
 rowHeight,
 indexColumnWidth,
 artworkColumnWidth,
 artworkSize
 };
 }

 applyListSize(
 value,
 options = {}
 ) {
 if (!window.state) {
 return this.listDefault;
 }

 const nextSize =
 this.normalizeListSize(
 value
 );

 const previousSize =
 this.normalizeListSize(
 window.state.rowHeight
 );

 const trackBody =
 document.getElementById(
 'tracklist-body'
 );

 const preserveScroll =
 options.preserveScroll === true;

 let logicalScrollPosition =
 null;

 if (
 preserveScroll &&
 trackBody &&
 previousSize > 0
 ) {
 logicalScrollPosition =
 trackBody.scrollTop /
 previousSize;
 }

 const geometry =
 this._getListGeometry(
 nextSize
 );

 const rootStyle =
 document.documentElement.style;

 rootStyle.setProperty(
 '--library-list-row-height',
 `${geometry.rowHeight}px`
 );

 rootStyle.setProperty(
 '--library-list-index-column-width',
 `${geometry.indexColumnWidth}px`
 );

 rootStyle.setProperty(
 '--library-list-artwork-column-width',
 `${geometry.artworkColumnWidth}px`
 );

 rootStyle.setProperty(
 '--library-list-artwork-size',
 `${geometry.artworkSize}px`
 );

 window.state.rowHeight =
 geometry.rowHeight;

 if (
 logicalScrollPosition !== null &&
 trackBody
 ) {
 trackBody.scrollTop =
 logicalScrollPosition *
 geometry.rowHeight;
 }

 if (
 options.renderTracklist !== false &&
 window.Tracklist &&
 typeof window.Tracklist.render ===
 'function'
 ) {
 window.Tracklist.render();
 }

 return geometry.rowHeight;
 }

 applyGridSize(value) {
 const nextSize =
 this.normalizeGridSize(
 value
 );

 document.documentElement.style
 .setProperty(
 '--library-grid-card-min-width',
 `${nextSize}px`
 );

 return nextSize;
 }

 applyConfig(config) {
 const safeConfig =
 config &&
 typeof config === 'object'
 ? config
 : {};

 const listSize =
 this.getListSize(
 safeConfig
 );

 const gridSize =
 this.getGridSize(
 safeConfig
 );

 this.applyListSize(
 listSize,
 {
 preserveScroll: false,
 renderTracklist: false
 }
 );

 this.applyGridSize(
 gridSize
 );

 return {
 listSize,
 gridSize
 };
 }
}

window.LibrarySizing =
 new LibrarySizingManager();

