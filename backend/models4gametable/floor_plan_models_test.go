package models4gametable

import (
	"math"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func rectShape() PlacementShape {
	return PlacementShape{Kind: PlacementShapeRect, Width: 120, Height: 120}
}

func placement(id string) TablePlacement {
	return TablePlacement{TableID: id, Shape: rectShape()}
}

func validPlan() *VenueFloorPlanDbo {
	return &VenueFloorPlanDbo{
		SchemaVersion: FloorPlanSchemaVersion,
		Width:         1200,
		Height:        800,
		Placements:    []TablePlacement{placement("tbl-1")},
	}
}

func TestVenueFloorPlanDbo_Validate_AcceptsAValidPlan(t *testing.T) {
	require.NoError(t, validPlan().Validate())
}

func TestVenueFloorPlanDbo_Validate_RejectsTooManyPlacements(t *testing.T) {
	plan := validPlan()
	plan.Placements = nil
	for i := 0; i <= MaxFloorPlanPlacements; i++ {
		plan.Placements = append(plan.Placements, placement(string(rune('a'+i%26))+itoa(i)))
	}
	err := plan.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "at most 300 placements")
}

func TestVenueFloorPlanDbo_Validate_RejectsTooManySeatsOnOnePlacement(t *testing.T) {
	plan := validPlan()
	seats := make([]SeatSpec, 0, MaxSeatsPerPlacement+1)
	for i := 0; i <= MaxSeatsPerPlacement; i++ {
		seats = append(seats, SeatSpec{ID: "s" + itoa(i), Kind: SeatKindChair})
	}
	plan.Placements[0].Seats = seats
	err := plan.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "at most 64 seats")
}

func TestVenueFloorPlanDbo_Validate_RejectsDuplicateTableIDs(t *testing.T) {
	plan := validPlan()
	plan.Placements = append(plan.Placements, placement("tbl-1"))
	err := plan.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "duplicate placement")
}

func TestVenueFloorPlanDbo_Validate_RejectsUnknownSchemaVersion(t *testing.T) {
	plan := validPlan()
	plan.SchemaVersion = FloorPlanSchemaVersion + 7
	require.Error(t, plan.Validate())
}

func TestPlacementShape_Validate(t *testing.T) {
	square := []PlanPoint{{X: -10, Y: -10}, {X: 10, Y: -10}, {X: 10, Y: 10}, {X: -10, Y: 10}}

	tests := []struct {
		name    string
		shape   PlacementShape
		wantErr string
	}{
		{"rect", rectShape(), ""},
		{"circle", PlacementShape{Kind: PlacementShapeCircle, Diameter: 130}, ""},
		{"convex polygon", PlacementShape{Kind: PlacementShapePolygon, Vertices: square}, ""},
		{"rect without size", PlacementShape{Kind: PlacementShapeRect}, "positive width and height"},
		{"circle without diameter", PlacementShape{Kind: PlacementShapeCircle}, "positive diameter"},
		{"polygon with two points", PlacementShape{Kind: PlacementShapePolygon, Vertices: square[:2]}, "at least 3 vertices"},
		{"missing kind", PlacementShape{}, "shape.kind"},
		{"unknown kind", PlacementShape{Kind: "hexagonish"}, "unknown shape kind"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := tt.shape.Validate()
			if tt.wantErr == "" {
				assert.NoError(t, err)
				return
			}
			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.wantErr)
		})
	}
}

// Convexity is enforced server-side, not only in the browser: a concave
// outline stored here would make every seat normal ambiguous for every future
// reader of the record.
func TestPlacementShape_Validate_RejectsConcaveOutline(t *testing.T) {
	arrowhead := []PlanPoint{{X: 0, Y: 0}, {X: 100, Y: 0}, {X: 50, Y: 40}, {X: 100, Y: 100}, {X: 0, Y: 100}}
	shape := PlacementShape{Kind: PlacementShapePolygon, Vertices: arrowhead}
	err := shape.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "convex")
}

func TestPlacementShape_Validate_RejectsTooManyVertices(t *testing.T) {
	vertices := make([]PlanPoint, 0, MaxOutlineVertices+1)
	for i := 0; i <= MaxOutlineVertices; i++ {
		vertices = append(vertices, PlanPoint{X: float64(i), Y: float64(i * i)})
	}
	err := PlacementShape{Kind: PlacementShapePolygon, Vertices: vertices}.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "at most 32 vertices")
}

func TestIsConvexOutline(t *testing.T) {
	tests := []struct {
		name     string
		vertices []PlanPoint
		want     bool
	}{
		{"square", []PlanPoint{{X: 0, Y: 0}, {X: 10, Y: 0}, {X: 10, Y: 10}, {X: 0, Y: 10}}, true},
		{"triangle", []PlanPoint{{X: 0, Y: 0}, {X: 10, Y: 0}, {X: 5, Y: 8}}, true},
		{"clockwise square", []PlanPoint{{X: 0, Y: 10}, {X: 10, Y: 10}, {X: 10, Y: 0}, {X: 0, Y: 0}}, true},
		{"collinear point on an edge", []PlanPoint{{X: 0, Y: 0}, {X: 5, Y: 0}, {X: 10, Y: 0}, {X: 10, Y: 10}, {X: 0, Y: 10}}, true},
		{"concave arrowhead", []PlanPoint{{X: 0, Y: 0}, {X: 10, Y: 0}, {X: 5, Y: 4}, {X: 10, Y: 10}, {X: 0, Y: 10}}, false},
		{"two points", []PlanPoint{{X: 0, Y: 0}, {X: 10, Y: 0}}, false},
		{"all on one line", []PlanPoint{{X: 0, Y: 0}, {X: 5, Y: 0}, {X: 10, Y: 0}}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assert.Equal(t, tt.want, IsConvexOutline(tt.vertices))
		})
	}
}

func TestSeatSpec_Validate(t *testing.T) {
	assert.NoError(t, SeatSpec{ID: "s1", Kind: SeatKindChair}.Validate())
	assert.NoError(t, SeatSpec{ID: "s1", Kind: SeatKindBench, Length: 90}.Validate())
	require.Error(t, SeatSpec{Kind: SeatKindChair}.Validate())
	require.Error(t, SeatSpec{ID: "s1"}.Validate())
	require.Error(t, SeatSpec{ID: "s1", Kind: "hammock"}.Validate())
}

func TestSaveFloorPlanRequest_Validate(t *testing.T) {
	request := SaveFloorPlanRequest{
		SchemaVersion: FloorPlanSchemaVersion,
		Placements:    []TablePlacement{placement("tbl-1")},
	}
	assert.NoError(t, request.Validate())

	noVersion := request
	noVersion.SchemaVersion = 0
	require.Error(t, noVersion.Validate())

	badShape := request
	badShape.Placements = []TablePlacement{{TableID: "tbl-1"}}
	require.Error(t, badShape.Validate())
}

// ToDbo must take who saved it from the caller, never from the request body.
func TestSaveFloorPlanRequest_ToDbo_StampsCallerAndTime(t *testing.T) {
	request := SaveFloorPlanRequest{SchemaVersion: FloorPlanSchemaVersion, Width: 100, Height: 50}
	dbo := request.ToDbo("user-7", "2026-09-01T10:00:00Z")
	assert.Equal(t, "user-7", dbo.UpdatedBy)
	assert.Equal(t, "2026-09-01T10:00:00Z", dbo.UpdatedAt)
	assert.Equal(t, float64(100), dbo.Width)
}

func TestFormatFloorPlanTimestamp_IsUTCRFC3339(t *testing.T) {
	at := time.Date(2026, 9, 1, 12, 30, 0, 0, time.FixedZone("IST", 3600))
	assert.Equal(t, "2026-09-01T11:30:00Z", FormatFloorPlanTimestamp(at))
}

func TestFloorPlanRoom_Validate(t *testing.T) {
	assert.NoError(t, FloorPlanRoom{ID: "main", Name: "Main Hall"}.Validate())
	require.Error(t, FloorPlanRoom{Name: "Main Hall"}.Validate())
}

func itoa(i int) string {
	if i == 0 {
		return "0"
	}
	digits := ""
	for i > 0 {
		digits = string(rune('0'+i%10)) + digits
		i /= 10
	}
	return digits
}

// A pentagram — every second vertex of a pentagon — turns the SAME way at every
// vertex, so a pure sign-of-cross-product test calls it convex. It is
// self-intersecting. This is the case that made the turning check necessary.
func TestIsConvexOutline_RejectsSelfIntersectingStarPolygons(t *testing.T) {
	star := func(points, step int) []PlanPoint {
		vertices := make([]PlanPoint, 0, points)
		for i := 0; i < points; i++ {
			angle := 2 * math.Pi * float64((i*step)%points) / float64(points)
			vertices = append(vertices, PlanPoint{X: 100 * math.Cos(angle), Y: 100 * math.Sin(angle)})
		}
		return vertices
	}

	pentagram := star(5, 2)
	assert.False(t, IsConvexOutline(pentagram), "a {5/2} pentagram is not a convex outline")
	// And the property that gives it away: it goes round twice.
	assert.InDelta(t, 4*math.Pi, math.Abs(TotalTurning(pentagram)), 1e-6)

	assert.False(t, IsConvexOutline(star(7, 2)), "a {7/2} star is not convex")
	assert.False(t, IsConvexOutline(star(7, 3)), "a {7/3} star is not convex")

	// The convex pentagon built from the same points still passes.
	pentagon := star(5, 1)
	assert.True(t, IsConvexOutline(pentagon))
	assert.InDelta(t, 2*math.Pi, math.Abs(TotalTurning(pentagon)), 1e-6)
}

func TestPlacementShape_Validate_RejectsPentagram(t *testing.T) {
	vertices := make([]PlanPoint, 0, 5)
	for i := 0; i < 5; i++ {
		angle := 2 * math.Pi * float64((i*2)%5) / 5
		vertices = append(vertices, PlanPoint{X: 100 * math.Cos(angle), Y: 100 * math.Sin(angle)})
	}
	err := PlacementShape{Kind: PlacementShapePolygon, Vertices: vertices}.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "convex")
}

// A plan is drawn in a room. A coordinate of 1e300 is a malformed payload, and
// storing it would break every renderer that later reads the record.
func TestVenueFloorPlanDbo_Validate_RejectsOutOfRangeGeometry(t *testing.T) {
	tests := []struct {
		name  string
		apply func(p *VenueFloorPlanDbo)
	}{
		{"placement x", func(p *VenueFloorPlanDbo) { p.Placements[0].X = 1e300 }},
		{"placement y", func(p *VenueFloorPlanDbo) { p.Placements[0].Y = -1e300 }},
		{"rotation", func(p *VenueFloorPlanDbo) { p.Placements[0].RotationDeg = math.Inf(1) }},
		{"rect width", func(p *VenueFloorPlanDbo) { p.Placements[0].Shape.Width = 1e300 }},
		{"floor extent", func(p *VenueFloorPlanDbo) { p.Width = 1e300 }},
		{"seat position", func(p *VenueFloorPlanDbo) {
			p.Placements[0].Seats = []SeatSpec{{ID: "s1", Kind: SeatKindChair, X: 1e300}}
		}},
		{"polygon vertex", func(p *VenueFloorPlanDbo) {
			p.Placements[0].Shape = PlacementShape{Kind: PlacementShapePolygon, Vertices: []PlanPoint{
				{X: 0, Y: 0}, {X: 1e300, Y: 0}, {X: 0, Y: 10},
			}}
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			plan := validPlan()
			tt.apply(plan)
			require.Error(t, plan.Validate())
		})
	}
}

func TestVenueFloorPlanDbo_Validate_CapsStringLengths(t *testing.T) {
	long := strings.Repeat("x", MaxPlanLabelLength+1)
	longID := strings.Repeat("x", MaxPlanIDLength+1)

	tests := []struct {
		name  string
		apply func(p *VenueFloorPlanDbo)
	}{
		{"label", func(p *VenueFloorPlanDbo) { p.Placements[0].Label = long }},
		{"tableId", func(p *VenueFloorPlanDbo) { p.Placements[0].TableID = longID }},
		{"category", func(p *VenueFloorPlanDbo) { p.Placements[0].Category = longID }},
		{"status", func(p *VenueFloorPlanDbo) { p.Placements[0].Status = longID }},
		{"roomId", func(p *VenueFloorPlanDbo) { p.Placements[0].RoomID = longID }},
		{"seat id", func(p *VenueFloorPlanDbo) {
			p.Placements[0].Seats = []SeatSpec{{ID: longID, Kind: SeatKindChair}}
		}},
		{"room name", func(p *VenueFloorPlanDbo) { p.Rooms = []FloorPlanRoom{{ID: "main", Name: long}} }},
		{"room id", func(p *VenueFloorPlanDbo) { p.Rooms = []FloorPlanRoom{{ID: longID, Name: "Main"}} }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			plan := validPlan()
			tt.apply(plan)
			require.Error(t, plan.Validate())
		})
	}
}

func TestVenueFloorPlanDbo_Validate_RejectsDuplicateSeatAndRoomIDs(t *testing.T) {
	plan := validPlan()
	plan.Placements[0].Seats = []SeatSpec{
		{ID: "s1", Kind: SeatKindChair},
		{ID: "s1", Kind: SeatKindChair},
	}
	err := plan.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "more than one seat")

	plan = validPlan()
	plan.Rooms = []FloorPlanRoom{{ID: "main", Name: "Main"}, {ID: "main", Name: "Also Main"}}
	err = plan.Validate()
	require.Error(t, err)
	assert.Contains(t, err.Error(), "duplicate room id")
}

// -45 and 315 are the same table. Two records that disagree only in how the
// angle was spelled would otherwise compare as different plans.
func TestNormalizeRotation(t *testing.T) {
	assert.Equal(t, float64(315), NormalizeRotation(-45))
	assert.Equal(t, float64(0), NormalizeRotation(360))
	assert.Equal(t, float64(90), NormalizeRotation(450))
	assert.Equal(t, float64(45), NormalizeRotation(45))
	assert.Equal(t, float64(0), NormalizeRotation(math.NaN()))
	assert.Equal(t, float64(0), NormalizeRotation(math.Inf(-1)))
}

func TestSaveFloorPlanRequest_ToDbo_NormalizesRotation(t *testing.T) {
	request := SaveFloorPlanRequest{
		SchemaVersion: FloorPlanSchemaVersion,
		Placements:    []TablePlacement{{TableID: "tbl-1", Shape: rectShape(), RotationDeg: -45}},
	}
	dbo := request.ToDbo("u1", "t")
	assert.Equal(t, float64(315), dbo.Placements[0].RotationDeg)
	// The caller's own slice is left alone.
	assert.Equal(t, float64(-45), request.Placements[0].RotationDeg)
}
