package gametableext

import (
	"encoding/json"
	"net/http"
)

// writeRouteError writes an error response itself rather than going through
// apicore.ReturnStatus.
//
// TWO THINGS ARE WRONG WITH ReturnStatus FOR A BROWSER CLIENT, and this exists
// because of both:
//
//  1. It IGNORES the status code it is given whenever err is non-nil: it hands
//     the error to httpserver.HandleError, which derives its own status and only
//     ever produces 400, 401 or 500. There is no route through it to a 409, and
//     the floor plan editor's whole reload-on-conflict behaviour hangs off that
//     code. A 403 for "you are not a member of this venue" is likewise
//     flattened into a 500, which reads as "the server is broken" rather than
//     "you may not do that".
//  2. It writes the status BEFORE Access-Control-Allow-Origin, so the header
//     lands after the header block has been flushed and the browser reports an
//     opaque CORS failure instead of the message the handler carefully wrote.
//
// The Origin echoed here was already checked against the extension's known
// hosts by apicore.VerifyRequest before the handler ran — an unacceptable
// origin never reaches this line. Echoing it is what lets the browser read the
// error at all.
//
// Upstream note: this workaround belongs in sneat-go-core, not in three copies
// across the fleet. It stays local until that is fixed there, because a route
// whose errors a browser cannot read is a route that cannot report a refusal —
// which is exactly what this stream is removing from the venue bot surface.
func writeRouteError(w http.ResponseWriter, r *http.Request, statusCode int, code, message string) {
	if origin := r.Header.Get("Origin"); origin != "" {
		if header := w.Header(); header.Get("Access-Control-Allow-Origin") == "" {
			header.Set("Access-Control-Allow-Origin", origin)
		}
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})
}
