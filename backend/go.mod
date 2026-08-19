module github.com/sneat-co/gametable/backend

go 1.26

require (
	github.com/sneat-co/calendarius/backend v0.0.0
	github.com/sneat-co/sneat-core-modules v0.61.0
	github.com/sneat-co/sneat-go-core v0.63.0
	github.com/stretchr/testify v1.11.1
	github.com/strongo/validation v0.0.10
)

require (
	github.com/RoaringBitmap/roaring/v2 v2.24.0 // indirect
	github.com/alexsergivan/transliterator v1.0.1 // indirect
	github.com/bits-and-blooms/bitset v1.24.6 // indirect
	github.com/bots-go-framework/bots-fw-store v0.14.1 // indirect
	github.com/crediterra/money v0.3.5 // indirect
	github.com/dal-go/dalgo v0.64.6 // indirect
	github.com/dal-go/record v0.1.2 // indirect
	github.com/davecgh/go-spew v1.1.1 // indirect
	github.com/gosimple/slug v1.15.0 // indirect
	github.com/gosimple/unidecode v1.0.1 // indirect
	github.com/mschoch/smat v0.2.0 // indirect
	github.com/pmezard/go-difflib v1.0.0 // indirect
	github.com/sneat-co/ext-calendarius/backend v0.0.5 // indirect
	github.com/sneat-co/ext-contactus/backend v0.1.7 // indirect
	github.com/strongo/analytics v0.2.5 // indirect
	github.com/strongo/decimal v0.1.2 // indirect
	github.com/strongo/logus v0.4.1 // indirect
	github.com/strongo/random v0.0.1 // indirect
	github.com/strongo/slice v0.3.5 // indirect
	github.com/strongo/strongoapp v0.31.50 // indirect
	gopkg.in/yaml.v3 v3.0.1 // indirect
)

replace (
	github.com/sneat-co/calendarius/backend => ../../calendarius/backend
	github.com/sneat-co/ext-calendarius/backend => ../../ext-calendarius/backend
	github.com/sneat-co/ext-contactus/backend => ../../ext-contactus/backend
	github.com/sneat-co/sneat-core-modules => ../../sneat-core-modules
	github.com/sneat-co/sneat-go-core => ../../sneat-go-core
)
