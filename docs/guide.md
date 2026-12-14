# Guide to every function

The settings page opens from the apps menu on the centre screen. Changes show on the cluster at once and are kept.

- [Reading the cluster](#reading-the-cluster)
- [Setups](#setups) · [Drive modes](#drive-modes) · [Gauges](#gauges) · [Colours](#colours) · [Engine](#engine) · [Warnings](#warnings) · [Settings](#settings)
- [Adding a value](#adding-a-value)

## Reading the cluster

![Sport](images/sport.png)

| Where | What |
| --- | --- |
| Middle | The revs, the drive mode, the gear and the speed. Next to the gear, [D, S or M](#d-s-and-m). |
| Under the dial | A bar for how much of the engine's power you are using. |
| Left | The panel for this drive mode: trip, performance, tyres, G-force or a list of your own. |
| Right | Four bars and two readouts, all yours to choose. |
| Bottom left | The outside temperature. Blue below 3 °C (37 °F): it may freeze. |
| Bottom right | The time. |

**Colours mean something.** Blue is still warming up, yellow is close to a limit, red is past it: see [Warnings](#warnings). The redline sits
lower while the oil is cold, as on the Artura, and moves up as it warms.

### D, S and M

![D in a plain frame, S in an orange frame, M filled in orange](images/shifter.png)

What the car itself reports: **D** for normal drive, **S** with the shifter pushed over, **M** when you shift by hand. Standing still with no gear
in, the letter takes the gear's place, like P, R and N.

### Boost

![Full boost: arrows run up the red bar](images/full-boost.png)

The boost bar goes from neutral over yellow to red as the pressure rises. From 92 % of full boost, arrows of light run up the bar and it glows, until
boost falls under 80 %. Nothing else moves. The boost row of the Performance panel does the same.

**Full boost** is learnt from your engine. The scale starts at 1.2 bar (17 psi) and grows with the most boost your engine has held. Once the
engine has been near full load it also shrinks to fit, so do one full-throttle run, warm and where it is allowed. Stock engines differ a lot:
tuners give [8 to 11 psi for a B58](https://bmwtuning.co/bmw-b58-stock-turbo-max-boost/), though an M340i owner there saw 20, and
[12 to 13 psi for a B48](https://bmwtuning.co/bmw-b48-max-boost-stock-turbo/). You can also pick a number yourself, under **Engine, Full
boost**. Choosing "Learns your engine" again starts over, for example after a tune.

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
| Most power, Most torque | The full scale of their gauges. |
| Full boost | The end of the boost scale: learnt from your engine, or a number of your own. See [Boost](#boost). |
| Full boost animation | The running light in the boost bar. |
| Fuel tank | For the fuel percentage. |
| Fuel and range, bottom left | See [above](#fuel-and-range). |

## Warnings

![The Warnings page](images/page-warnings.png)

| Blue while warming up, red tyre on the left | Yellow close to a limit, red past it |
| --- | --- |
| ![Blue water, oil and transmission; one yellow and one red tyre](images/cold.png) | ![Red water, oil and transmission](images/hot.png) |

| Value | Blue below | Yellow from | Red from | Based on |
| --- | --- | --- | --- | --- |
| Engine oil | 77 °C (171 °F) | 120 °C (248 °F) | 130 °C (266 °F) | B58 tuners: [no hard driving below 170 °F, thicker oil for 240 °F and up](https://goracebox.com/blogs/maintenance-guides/bmw-b58-s58-maintenance-guide). M240i owners [saw up to 114 °C on track](https://www.2addicts.com/forums/showthread.php?t=1435926); M2 owners [advise to stay under 132 °C](https://f87.bimmerpost.com/forums/showthread/1734052/what-is-the-safe-oil-and-water-temp-on-track). |
| Water | 70 °C (158 °F) | 113 °C (235 °F) | 117 °C (243 °F) | Normal is [about 105 to 112 °C](https://www.go-parts.com/garage/obd-p0128-bmw-x3-2018-2024-b46-2-0l) on a B46. A B58 owner reports [116 °C as the last normal value, 117 °C as the first alert](https://www.bimmerfest.com/threads/b58-g05-x5-40i-cooling-circuits.1477952/). |
| Transmission oil | 50 °C (122 °F) | 110 °C (230 °F) | 120 °C (248 °F) | A cautious guess. No published limit found for the ZF 8-speed. |
| Intake air | never | 50 °C (122 °F) | 65 °C (149 °F) | A guess. B58 tuners show a [stock torque limit that holds up to 65](https://ecutek.atlassian.net/wiki/spaces/SUPPORT/pages/170557464/B58+Tuning+Guide), without naming the unit. |
| Tyre pressure | | 7 % under the target, or 15 % over | 15 % under | **The car's own target** for each axle, or a pressure you pick. No target known: 2.1 and 1.9 bar (30 and 28 psi). |
| Tyre temperature | 15 °C (59 °F) | 85 °C (185 °F) | 95 °C (203 °F) | A guess for road tyres. |
| Fuel, range | | 20 %, 100 km (62 mi) | 12 %, 60 km (37 mi) | |
| 12 V, 48 V | | 12.2 V, 25 % | 11.8 V, 15 % | |

The car reports temperatures but no limits for them, and none of BMW's own were found, so check them against your engine. Yellow moves
along when you change a red limit. These colours don't replace BMW's warnings.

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
