// The browser build has no web server: a game's mount() asks express for static folders,
// which the Pages site already is. Nothing to do.
module.exports = { static: () => null };
