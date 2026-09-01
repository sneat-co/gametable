package const4gametable

// ExtensionID is the canonical GameTable extension id, and therefore the id of
// the space-module record at /spaces/{spaceID}/ext/{ExtensionID}.
//
// It is declared here rather than in `gametableext` because the facade layer
// needs it and `gametableext` imports the facade — the other direction would
// be an import cycle. `gametableext.ExtensionID` must stay equal to this;
// TestExtensionIDsAgree in gametableext proves it.
const ExtensionID = "gametable"
