# Orphira — Privacy Notice

Last updated: December 2026

Orphira is designed primarily as a local music player. Core playback and library features operate on files stored on the user's device. Optional online features and independently installed plugins may communicate with third-party services.

## Local data

Depending on the features used, Orphira may store application preferences, library information, playlists, playback and listening history, cached metadata, artwork, lyrics, and other application data in its local user-data directory. Music files remain at the locations chosen by the user; Orphira does not need to upload complete local audio files for ordinary local playback.

Orphira may create local backups of application data. Backup frequency, retention, and available controls may vary by application version and settings.

## Optional online services

When a user invokes an online feature, Orphira may send the information needed for that request. Depending on the service, this can include artist and track names, album information, track duration, identifiers, search terms, or an acoustic fingerprint generated locally by fpcalc.

For acoustic identification, the fingerprint and associated technical information may be sent to AcoustID. The original audio file is processed locally and is not sent by the fingerprinting request.

Orphira may also communicate with services such as MusicBrainz, Cover Art Archive, LRCLIB, Wikimedia projects, and Last.fm when the corresponding feature is used. The destination service receives ordinary connection information such as the user's IP address and may process data under its own privacy policy.

See [Third-Party Services](Licenses/Third_party_services.md) for additional service-specific information.

## Last.fm

Last.fm integration is optional. When connected and enabled, Orphira may send artist, track title, album, duration, and playback timestamp for now-playing updates and scrobbling. Artist and track recommendation lookups may send the corresponding artist or track search parameters.

Last.fm credentials are stored using Electron's `safeStorage` encryption when available. Pending scrobbles are stored locally for retry. Disconnecting removes locally stored credentials and the pending queue; it does not delete information already held by Last.fm.

## Plugins

Plugins are independently developed software and may access data or communicate with services according to their implementation and granted permissions. Review a plugin's documentation and trustworthiness before installing it. A plugin's privacy practices may differ from Orphira's.

## Data control

Users can manage local application data through the application where supported, or remove Orphira's local user-data directory after closing the application. Removing local data does not delete information held by third-party service providers, and uninstalling Orphira may not automatically remove all user data.

## Changes and contact

This notice may be updated when application functionality or data handling changes. Questions about this notice can be sent to orphiraplayer@gmail.com.
