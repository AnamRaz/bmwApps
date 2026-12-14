# Guide to every function

The settings page opens from the apps menu on the centre screen. Changes show on the cluster at once and are kept.

- [Reading the cluster](#reading-the-cluster)
- [Setups](#setups) · [Drive modes](#drive-modes) · [Gauges](#gauges) · [Colours](#colours) · [Engine](#engine) · [Settings](#settings)
- [Adding a value](#adding-a-value)

## Reading the cluster

![Sport](images/sport.png)

| Where | What |
| --- | --- |
| Middle | The revs, the drive mode, the gear and the speed. Next to the gear: **A** automatic, **S** sport, **M** manual. |
| Under the dial | A bar for how much of the engine's power you are using. |
| Left | The panel for this drive mode: trip, performance, tyres, G-force or a list of your own. |
| Right | Four bars and two readouts, all yours to choose. |
| Bottom left | The outside temperature. Blue below 3 °C (37 °F): it may freeze. |
| Bottom right | The time. |

**Colours mean something.** Blue numbers are still cold, red ones too hot or too low (a tyre, the fuel). The redline sits lower
while the oil is cold, as on the Artura, and moves up as it warms.

### Shift lights

They fill up towards the shift point, then everything flashes until the revs fall. **Left to right** is the Artura's way;
**Outside in (GT)** fills from both ends to the middle. The Track look always has them; the round dials can have them as a row on top.

### Fuel and range

![Fuel level and range under the left line](images/fuel-range.png)

A row under the left panel for setups that don't show fuel or range elsewhere. Under **Engine, "Fuel and range, bottom left"**:

- **Where not shown already** (default): only what is missing. Track day has the fuel level on the right, so only the range is added.
- **Always**: both, in every look.
- **Off**: never.

### 48 V battery

![The 48 V battery with its charge and a plus sign while charging](images/battery-48v.png)

For mild hybrids, off by default: **Settings, 48 V battery**. The plus sign means it is charging. This reading is not yet confirmed on a car.

## Setups

![The Setups page](images/page-setups.png)

One tap sets every look, colour, panel and gauge. Units and the engine's data stay as they are.

| Setup | For |
| --- | --- |
| **Artura** | A look for every drive mode, M colours in Sport Plus and Individual. The default. |
| **Track day** | Oil, water and trans temperatures, boost, tyres, GT shift lights; the same in every drive mode. |
| **Canyon** | G-force, boost and temperatures around the Sport dial, GT shift lights. |
| **Drag** | Big speed, power, torque and boost with their peaks. |
| **Road trip** | A calm ring, trip, range and fuel; no shift lights. |
| **Engine watch** | Boost, timing, rail pressure, throttle, volts and four temperatures. |
| **BMW orange** | Classic orange lighting everywhere. |

| Road trip | BMW orange |
| --- | --- |
| ![Road trip](images/setup-trip.png) | ![BMW orange](images/setup-orange.png) |

**My setup 1 to 3:** change whatever you like, then press **Save here**. Tap the card to bring it back, **Replace** to overwrite it.

## Drive modes

![The Drive modes page](images/page-modes.png)

For each of the five modes: the **look** (Electric, Comfort, Sport, Track or BMW's own), the **colours** and the **left panel**. Tap a dial to
see it on the cluster for 15 seconds. **Change with the drive mode** can also fix one look for all modes. **Reset trip and peaks** starts the trip and
the peak values again.

Left panels: **Trip**, **Performance** (power, torque, boost with peaks), **Tyres** (pressure and temperature of each), **G-force** (a live dot
and the peaks), **My list** (five values of your choice) or **Empty**.

## Gauges

![The Gauges page](images/page-gauges.png)

Pick a place on the left, then what it shows. The live value is next to each name, so you can see what your car provides.

| Group | Values |
| --- | --- |
| Temperatures | Engine oil, Water, Transmission oil ¹, Intake air ¹, Outside |
| Pressures | Boost ¹, Fuel rail pressure ¹, Air pressure ¹ |
| Engine | Power ², Torque, Engine speed, Throttle ¹, Ignition timing ¹, 12 V supply ¹, 48 V battery ¹ |
| Tyres | Lowest pressure ², Hottest tyre ², Pressure front left, Temp front left, Pressure front right, Temp front right, Pressure rear left, Temp rear left, Pressure rear right, Temp rear right |
| Trip | Range, Fuel level, Speed, Trip distance ², Driving time ², Average speed ² |
| Peaks | Cornering g ², Peak cornering g ², Peak power ², Peak torque ², Peak boost ¹, Top speed ² |

¹ Read from a control unit, only while something shows it. Not every car answers. Boost and transmission temperature use the car's
own signal where there is one.

² Worked out by the app. Power is torque times engine speed, at the crank.

The rest are signals the car sends by itself.

## Colours

![The Colours page](images/page-colours.png)

Twelve schemes, separately for each drive mode. **Match the look** uses each look's own. **M Tricolour**, **M Competition** and **M Performance** are
the BMW M ones. **Use these colours in every mode** copies the choice; **Brightness** dims everything.

## Engine

![The Engine page](images/page-engine.png)

| Setting | What it does |
| --- | --- |
| Redline | Where the red zone starts; it also sets the end of the rev counter. |
| Shift point | How far before the redline the lights flash. |
| Shift lights | Left to right, outside in (GT), or off. |
| Shift lights over the round dials too | Adds the row to the Eco, Comfort and Sport looks. |
| Lower redline while the oil is cold | By 2000, 1500 or 750 rpm, below 25, 45 and 65 °C. |
| Power arc under the dial | The bar for how much power you are using. |
| Most power, Most torque, Boost scale | The full scale of their gauges. |
| Fuel tank | For the fuel percentage. |
| Fuel and range, bottom left | See [above](#fuel-and-range). |

## Settings

![The Settings page](images/page-settings.png)

| Setting | What it does |
| --- | --- |
| Units, Pressures, Power | US, UK or metric; psi or bar; hp, PS or kW. |
| Clock, Time zone | 12 or 24 hours. The car's clock runs on UTC, so pick your zone. |
| Big number in the middle | Speed, gear, or as the look has it. |
| Updates a second | 30 is the default. Choose fewer if the cluster ever flickers or drops out. |
| Needle sweep at the start | The needle runs to the end and back once when the car starts. |
| 48 V battery | For mild hybrids. |
| Swap left and right in G-force | If the dot moves the wrong way. |
| Leave room for the driver camera | Keeps the top middle free. |
| Leave BMW's bottom strip clear | BMW's own line at the bottom stays visible. |
| Start with the car | Off: only after you open the app. |
| Demo data | A made-up drive, for a parked car. |

## Adding a value

1. A control-unit read needs an entry in `config.units` in [app.json](../apps/artura_cluster/app.json). A signal needs a line in `_signals()` in
   [feed.js](../apps/artura_cluster/feed.js). Only read requests can be sent; the kit refuses everything else.
2. Add a line to `LIST` in [gauges.js](../apps/artura_cluster/gauges.js) with its name, icon, range and limits. The settings page and every
   gauge then offer it.
3. Run `node test/run.js`.
