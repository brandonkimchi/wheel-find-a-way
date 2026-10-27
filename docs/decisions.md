# Design decisions

| Decision                                        | Why                                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| Mobile-only; phone frame on desktop             | The product is used on a bike. Desktop visitors (graders) still see the real mobile UI. |
| Light UI, high-contrast green accent            | Readable in sunlight and at night; route line stands out over map colours.              |
| 52px minimum touch targets                      | Riders may wear gloves and tap while moving.                                            |
| Map is a placeholder for now                    | Map provider (LTA) not decided; screens are built around a swappable MapView.           |
| Panel under the map instead of a floating sheet | Matches the sketches; the map and the choices never overlap.                            |
