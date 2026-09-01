package models4gametable

import (
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/strongo/validation"
)

// The venue floor plan is a LAYOUT record and nothing else.
//
// It deliberately does not duplicate the table catalog. `REQ:
// physical-table-catalog` says a physical table is an `assetus` asset, and a
// second copy of name/dimensions/condition here would be a second truth that
// drifts. What lives here is the one fact assetus has no place for: where in
// the room a table stands, which way it faces, and where its seats are.
// `TablePlacement.TableID` is the join back to the asset.

// FloorPlanSchemaVersion is the version of the persisted layout shape. A
// reader that does not recognise the stored version refuses the record rather
// than guessing at its meaning.
const FloorPlanSchemaVersion = 1

// Caps on a stored floor plan. They exist so one venue cannot store a payload
// that no browser can render and no request can carry — the 256KB request cap
// on the PUT route is the outer bound, and these are the inner, meaningful
// ones. The web editor mirrors these EXACTLY (web/src/plan-editor/model.ts) so
// the operator is told before the round trip, not after it.
const (
	MaxFloorPlanPlacements = 300
	MaxSeatsPerPlacement   = 64
	MaxOutlineVertices     = 32
	MaxFloorPlanRooms      = 64
)

// MaxPlanCoordinate bounds every stored coordinate and dimension.
//
// A plan is drawn in a room, so a coordinate of 1e300 is not a big venue, it is
// a malformed or hostile payload. Without a bound it would be stored happily
// and then break every renderer that later reads the record — an SVG viewBox
// cannot survive it, and neither can the numbers derived from it.
const MaxPlanCoordinate = 1e6

// String caps. Long enough for any real label, short enough that a stored plan
// cannot be used as free-form blob storage on the venue's Space record.
const (
	MaxPlanIDLength    = 64
	MaxPlanLabelLength = 100
)

// PlanPoint is a point in plan units. Placement outlines are expressed in
// ITEM-LOCAL coordinates around the placement origin, so the stored geometry
// never has a rotation baked into it.
type PlanPoint struct {
	X float64 `json:"x" firestore:"x"`
	Y float64 `json:"y" firestore:"y"`
}

// Validate checks the point is a real, in-range coordinate.
func (v PlanPoint) Validate() error {
	if !isPlanCoordinate(v.X) || !isPlanCoordinate(v.Y) {
		return validation.NewErrBadRequestFieldValue("vertices",
			fmt.Sprintf("every coordinate must be a finite number within +/-%g", MaxPlanCoordinate))
	}
	return nil
}

func isPlanCoordinate(value float64) bool {
	return !math.IsNaN(value) && !math.IsInf(value, 0) && math.Abs(value) <= MaxPlanCoordinate
}

func checkLength(field, value string, max int) error {
	if len(value) > max {
		return validation.NewErrBadRequestFieldValue(field,
			fmt.Sprintf("must be at most %d characters, got %d", max, len(value)))
	}
	return nil
}

// PlacementShapeKind enumerates the outline forms a placement may take.
type PlacementShapeKind string

const (
	// PlacementShapeRect is an axis-aligned rectangle of Width x Height.
	PlacementShapeRect PlacementShapeKind = "rect"
	// PlacementShapeCircle is a circle of the given Diameter.
	PlacementShapeCircle PlacementShapeKind = "circle"
	// PlacementShapePolygon is a custom-drawn CONVEX outline.
	PlacementShapePolygon PlacementShapeKind = "polygon"
)

// PlacementShape is the outline of one placement, in item-local coordinates.
type PlacementShape struct {
	Kind     PlacementShapeKind `json:"kind" firestore:"kind"`
	Width    float64            `json:"width,omitempty" firestore:"width,omitempty"`
	Height   float64            `json:"height,omitempty" firestore:"height,omitempty"`
	Diameter float64            `json:"diameter,omitempty" firestore:"diameter,omitempty"`
	Vertices []PlanPoint        `json:"vertices,omitempty" firestore:"vertices,omitempty"`
}

// Validate checks the outline is one of the three known forms and, for a
// custom outline, that it is convex.
//
// Convexity is enforced HERE and not only in the browser: the request body is
// client-supplied and a concave outline would make every seat normal ambiguous
// for every future reader of this record.
func (v PlacementShape) Validate() error {
	switch v.Kind {
	case PlacementShapeRect:
		if v.Width <= 0 || v.Height <= 0 {
			return validation.NewErrBadRequestFieldValue("shape", "rect requires positive width and height")
		}
		if !isPlanCoordinate(v.Width) || !isPlanCoordinate(v.Height) {
			return validation.NewErrBadRequestFieldValue("shape",
				fmt.Sprintf("rect width and height must be within +/-%g", MaxPlanCoordinate))
		}
	case PlacementShapeCircle:
		if v.Diameter <= 0 {
			return validation.NewErrBadRequestFieldValue("shape", "circle requires a positive diameter")
		}
		if !isPlanCoordinate(v.Diameter) {
			return validation.NewErrBadRequestFieldValue("shape",
				fmt.Sprintf("circle diameter must be within +/-%g", MaxPlanCoordinate))
		}
	case PlacementShapePolygon:
		if len(v.Vertices) < 3 {
			return validation.NewErrBadRequestFieldValue("shape", "a custom outline needs at least 3 vertices")
		}
		if len(v.Vertices) > MaxOutlineVertices {
			return validation.NewErrBadRequestFieldValue("shape",
				fmt.Sprintf("a custom outline may hold at most %d vertices, got %d", MaxOutlineVertices, len(v.Vertices)))
		}
		for _, vertex := range v.Vertices {
			if err := vertex.Validate(); err != nil {
				return err
			}
		}
		if !IsConvexOutline(v.Vertices) {
			return validation.NewErrBadRequestFieldValue("shape",
				"a custom outline must be convex and must not cross itself")
		}
	case "":
		return validation.NewErrRequestIsMissingRequiredField("shape.kind")
	default:
		return validation.NewErrBadRequestFieldValue("shape.kind", fmt.Sprintf("unknown shape kind: %s", v.Kind))
	}
	return nil
}

// TotalTurning is the total signed turning, in radians, of one walk around the
// outline. A simple closed polygon turns through exactly +/-2*Pi; one that winds
// around itself turns through a multiple of that.
func TotalTurning(vertices []PlanPoint) float64 {
	n := len(vertices)
	total := 0.0
	for i := 0; i < n; i++ {
		a := vertices[i]
		b := vertices[(i+1)%n]
		c := vertices[(i+2)%n]
		inX, inY := b.X-a.X, b.Y-a.Y
		outX, outY := c.X-b.X, c.Y-b.Y
		if (inX == 0 && inY == 0) || (outX == 0 && outY == 0) {
			continue
		}
		total += math.Atan2(inX*outY-inY*outX, inX*outX+inY*outY)
	}
	return total
}

// turningTolerance separates one revolution from two. The gap it discriminates
// is 2*Pi wide, so the exact value only has to absorb floating-point drift.
const turningTolerance = 1e-6

// IsConvexOutline reports whether the vertices form a simple convex outline.
//
// Two checks, because the obvious one is not sufficient. The first is the
// familiar consistent-winding test: every turn must bend the same way, with
// collinear points tolerated.
//
// The second catches what winding alone cannot. A pentagram — the five-pointed
// star drawn as {5/2}, every second vertex of a pentagon — turns the SAME way
// at every vertex, so it passes a pure sign test while being self-intersecting
// and about as far from convex as a closed path gets. It gives itself away by
// turning through 4*Pi rather than 2*Pi: it goes round twice. Requiring one
// full revolution rejects it and every other star polygon with it.
//
// This matters on the server specifically because the outline arrives in a
// client-supplied request body, so the browser's identical check is a courtesy
// and this one is the guarantee.
func IsConvexOutline(vertices []PlanPoint) bool {
	n := len(vertices)
	if n < 3 {
		return false
	}
	sign := 0
	for i := 0; i < n; i++ {
		a := vertices[i]
		b := vertices[(i+1)%n]
		c := vertices[(i+2)%n]
		cross := (b.X-a.X)*(c.Y-b.Y) - (b.Y-a.Y)*(c.X-b.X)
		if cross == 0 {
			continue
		}
		current := 1
		if cross < 0 {
			current = -1
		}
		if sign == 0 {
			sign = current
		} else if current != sign {
			return false
		}
	}
	if sign == 0 {
		return false
	}
	return math.Abs(math.Abs(TotalTurning(vertices))-2*math.Pi) <= turningTolerance
}

// SeatKind is a chair (one person) or a bench (several sharing a run of edge).
type SeatKind string

const (
	// SeatKindChair is a single seat.
	SeatKindChair SeatKind = "chair"
	// SeatKindBench is a shared run of seating along one outline edge.
	SeatKindBench SeatKind = "bench"
)

// SeatSpec is one seat in item-local coordinates.
type SeatSpec struct {
	ID   string   `json:"id" firestore:"id"`
	Kind SeatKind `json:"kind" firestore:"kind"`
	X    float64  `json:"x" firestore:"x"`
	Y    float64  `json:"y" firestore:"y"`
	// FacingDeg is the outward normal of the edge the seat sits on, in degrees
	// clockwise from +x — the direction the occupant faces away from the table.
	FacingDeg float64 `json:"facingDeg" firestore:"facingDeg"`
	// Length along the edge. Benches only.
	Length float64 `json:"length,omitempty" firestore:"length,omitempty"`
}

// Validate checks a seat has an id and a known kind.
func (v SeatSpec) Validate() error {
	if strings.TrimSpace(v.ID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("seats[].id")
	}
	if err := checkLength("seats[].id", v.ID, MaxPlanIDLength); err != nil {
		return err
	}
	if !isPlanCoordinate(v.X) || !isPlanCoordinate(v.Y) || !isPlanCoordinate(v.FacingDeg) || !isPlanCoordinate(v.Length) {
		return validation.NewErrBadRequestFieldValue("seats[]",
			fmt.Sprintf("seat geometry must be finite and within +/-%g", MaxPlanCoordinate))
	}
	switch v.Kind {
	case SeatKindChair, SeatKindBench:
	case "":
		return validation.NewErrRequestIsMissingRequiredField("seats[].kind")
	default:
		return validation.NewErrBadRequestFieldValue("seats[].kind", fmt.Sprintf("unknown seat kind: %s", v.Kind))
	}
	return nil
}

// TablePlacement is where one physical table stands on the venue floor.
type TablePlacement struct {
	// TableID joins back to the assetus table asset. This record stores no
	// copy of the asset's own attributes.
	TableID string `json:"tableId" firestore:"tableId"`
	// Label is what the operator sees on the plan, e.g. "Table 7".
	Label       string         `json:"label,omitempty" firestore:"label,omitempty"`
	RoomID      string         `json:"roomId,omitempty" firestore:"roomId,omitempty"`
	X           float64        `json:"x" firestore:"x"`
	Y           float64        `json:"y" firestore:"y"`
	RotationDeg float64        `json:"rotationDeg" firestore:"rotationDeg"`
	Shape       PlacementShape `json:"shape" firestore:"shape"`
	Seats       []SeatSpec     `json:"seats,omitempty" firestore:"seats,omitempty"`
	// Category carries the venue's own table type, e.g. "square_4x4".
	Category string `json:"category,omitempty" firestore:"category,omitempty"`
	// Status is the operational state shown on the plan, e.g. "available".
	Status string `json:"status,omitempty" firestore:"status,omitempty"`
}

// Validate checks one placement against the per-placement caps.
func (v TablePlacement) Validate() error {
	if strings.TrimSpace(v.TableID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("placements[].tableId")
	}
	if err := checkLength("placements[].tableId", v.TableID, MaxPlanIDLength); err != nil {
		return err
	}
	if err := checkLength("placements[].label", v.Label, MaxPlanLabelLength); err != nil {
		return err
	}
	if err := checkLength("placements[].category", v.Category, MaxPlanIDLength); err != nil {
		return err
	}
	if err := checkLength("placements[].status", v.Status, MaxPlanIDLength); err != nil {
		return err
	}
	if err := checkLength("placements[].roomId", v.RoomID, MaxPlanIDLength); err != nil {
		return err
	}
	if !isPlanCoordinate(v.X) || !isPlanCoordinate(v.Y) {
		return validation.NewErrBadRequestFieldValue("placements[]",
			fmt.Sprintf("placement %s must sit within +/-%g", v.TableID, MaxPlanCoordinate))
	}
	if !isPlanCoordinate(v.RotationDeg) {
		return validation.NewErrBadRequestFieldValue("placements[].rotationDeg",
			fmt.Sprintf("placement %s has a rotation that is not a finite number", v.TableID))
	}
	if err := v.Shape.Validate(); err != nil {
		return fmt.Errorf("placement %s: %w", v.TableID, err)
	}
	if len(v.Seats) > MaxSeatsPerPlacement {
		return validation.NewErrBadRequestFieldValue("placements[].seats",
			fmt.Sprintf("a placement may hold at most %d seats, got %d", MaxSeatsPerPlacement, len(v.Seats)))
	}
	seenSeats := make(map[string]bool, len(v.Seats))
	for _, seat := range v.Seats {
		if err := seat.Validate(); err != nil {
			return fmt.Errorf("placement %s: %w", v.TableID, err)
		}
		if seenSeats[seat.ID] {
			return validation.NewErrBadRequestFieldValue("placements[].seats",
				fmt.Sprintf("placement %s has more than one seat with id %s", v.TableID, seat.ID))
		}
		seenSeats[seat.ID] = true
	}
	return nil
}

// NormalizeRotation folds a rotation into [0, 360) so the stored value is
// canonical: -45 and 315 are the same table, and two records that disagree only
// in how the angle was spelled would compare as different plans.
func NormalizeRotation(deg float64) float64 {
	if math.IsNaN(deg) || math.IsInf(deg, 0) {
		return 0
	}
	wrapped := math.Mod(deg, 360)
	if wrapped < 0 {
		wrapped += 360
	}
	return wrapped
}

// FloorPlanRoom is a named zone of the venue — "Main Hall", "The Dungeon".
// Layout only: it carries no capacity or booking semantics.
type FloorPlanRoom struct {
	ID   string `json:"id" firestore:"id"`
	Name string `json:"name" firestore:"name"`
}

// Validate checks a room has an id.
func (v FloorPlanRoom) Validate() error {
	if strings.TrimSpace(v.ID) == "" {
		return validation.NewErrRequestIsMissingRequiredField("rooms[].id")
	}
	if err := checkLength("rooms[].id", v.ID, MaxPlanIDLength); err != nil {
		return err
	}
	return checkLength("rooms[].name", v.Name, MaxPlanLabelLength)
}

// VenueFloorPlanDbo is the GameTable space-module record, stored at
// /spaces/{spaceID}/ext/gametable via dal4spaceus. Being the module DBO is
// what gives the floor plan membership authorization and a transaction for
// free — the space worker refuses a caller who is not in Space.Data.UserIDs.
//
// Note the storage path: the module collection is `ext`, not `modules`
// (coretypes.NewSpaceModuleKey / coremodels.ExtCollection).
type VenueFloorPlanDbo struct {
	SchemaVersion int              `json:"schemaVersion" firestore:"schemaVersion"`
	Width         float64          `json:"width,omitempty" firestore:"width,omitempty"`
	Height        float64          `json:"height,omitempty" firestore:"height,omitempty"`
	Rooms         []FloorPlanRoom  `json:"rooms,omitempty" firestore:"rooms,omitempty"`
	Placements    []TablePlacement `json:"placements,omitempty" firestore:"placements,omitempty"`
	// UpdatedAt is an RFC3339Nano timestamp AND the optimistic-concurrency
	// token: a PUT carrying a different expectedUpdatedAt is refused with 409
	// rather than silently overwriting another operator's save.
	UpdatedAt string `json:"updatedAt,omitempty" firestore:"updatedAt,omitempty"`
	UpdatedBy string `json:"updatedBy,omitempty" firestore:"updatedBy,omitempty"`
}

// Validate enforces the stored caps. dal4spaceus calls this before any write,
// so an over-cap plan can never reach Firestore.
func (v *VenueFloorPlanDbo) Validate() error {
	if v.SchemaVersion != 0 && v.SchemaVersion != FloorPlanSchemaVersion {
		return validation.NewErrBadRequestFieldValue("schemaVersion",
			fmt.Sprintf("unsupported floor plan schemaVersion %d, this build stores %d", v.SchemaVersion, FloorPlanSchemaVersion))
	}
	if !isPlanCoordinate(v.Width) || !isPlanCoordinate(v.Height) {
		return validation.NewErrBadRequestFieldValue("width/height",
			fmt.Sprintf("the floor extent must be finite and within +/-%g", MaxPlanCoordinate))
	}
	if len(v.Placements) > MaxFloorPlanPlacements {
		return validation.NewErrBadRequestFieldValue("placements",
			fmt.Sprintf("a floor plan may hold at most %d placements, got %d", MaxFloorPlanPlacements, len(v.Placements)))
	}
	if len(v.Rooms) > MaxFloorPlanRooms {
		return validation.NewErrBadRequestFieldValue("rooms",
			fmt.Sprintf("a floor plan may hold at most %d rooms, got %d", MaxFloorPlanRooms, len(v.Rooms)))
	}
	seen := make(map[string]bool, len(v.Placements))
	for _, placement := range v.Placements {
		if err := placement.Validate(); err != nil {
			return err
		}
		if seen[placement.TableID] {
			return validation.NewErrBadRequestFieldValue("placements",
				fmt.Sprintf("duplicate placement for table %s", placement.TableID))
		}
		seen[placement.TableID] = true
	}
	seenRooms := make(map[string]bool, len(v.Rooms))
	for _, room := range v.Rooms {
		if err := room.Validate(); err != nil {
			return err
		}
		if seenRooms[room.ID] {
			return validation.NewErrBadRequestFieldValue("rooms",
				fmt.Sprintf("duplicate room id %s", room.ID))
		}
		seenRooms[room.ID] = true
	}
	return nil
}

// SaveFloorPlanRequest is the PUT body: the whole layout plus the version of
// it the operator started editing from.
type SaveFloorPlanRequest struct {
	// ExpectedUpdatedAt is the UpdatedAt the client last read. An empty value
	// asserts "there was no saved plan when I started".
	ExpectedUpdatedAt string           `json:"expectedUpdatedAt"`
	SchemaVersion     int              `json:"schemaVersion"`
	Width             float64          `json:"width"`
	Height            float64          `json:"height"`
	Rooms             []FloorPlanRoom  `json:"rooms,omitempty"`
	Placements        []TablePlacement `json:"placements,omitempty"`
}

// Validate makes SaveFloorPlanRequest a facade.Request, so
// apicore.VerifyAuthenticatedRequestAndDecodeBody rejects a bad body before
// any handler code runs.
func (r *SaveFloorPlanRequest) Validate() error {
	if r.SchemaVersion == 0 {
		return validation.NewErrRequestIsMissingRequiredField("schemaVersion")
	}
	dbo := r.ToDbo("", "")
	return dbo.Validate()
}

// ToDbo turns the request into the record to store, stamping who saved it and
// when. The caller supplies both — nothing in the request body is trusted to
// say who the operator is.
func (r *SaveFloorPlanRequest) ToDbo(userID string, updatedAt string) *VenueFloorPlanDbo {
	placements := make([]TablePlacement, len(r.Placements))
	copy(placements, r.Placements)
	for i := range placements {
		placements[i].RotationDeg = NormalizeRotation(placements[i].RotationDeg)
	}
	return &VenueFloorPlanDbo{
		SchemaVersion: r.SchemaVersion,
		Width:         r.Width,
		Height:        r.Height,
		Rooms:         r.Rooms,
		Placements:    placements,
		UpdatedAt:     updatedAt,
		UpdatedBy:     userID,
	}
}

// FormatFloorPlanTimestamp renders the optimistic-concurrency token. One
// function so the writer and every comparison agree on the format.
func FormatFloorPlanTimestamp(t time.Time) string {
	return t.UTC().Format(time.RFC3339Nano)
}
