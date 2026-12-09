# The map

The map is built with [MapLibre](https://maplibre.org) (SCRUM-99). It is based on the third HTML
prototype (`maplibre-prototype-v3.html`), which was tested with the client first.

## What the user can do

**On Home** (`RoutePlanner.tsx`):

1. The map looks for the user's location as soon as it opens, so every search starts from there.
   The phone asks for permission the first time only. Tap the map to start somewhere else, or tap
   **My location** to centre the map on yourself again. The position stays on the phone.
2. Type where you want to go in the search bar ("Where are you going?") and pick a result, or press
   Enter for the first one. Tapping the map still works too, for a spot without an address. A place
   searched before the start is known is planned as soon as there is a start. Under the search bar,
   **Home** plans the walk home in one tap. The first time it says **Set home**: the user searches
   their address once and it is saved on this phone (see Privacy). The app finds up to three
   walking routes and counts the registered street lights along each one. Picking a result closes
   the phone's keyboard. While routes are shown, the search bar makes room for the map: only a round
   **×** stays at the top left, which clears the routes and brings the search bar back.

   The place chosen here is also the walk's destination ("Walking to …" on the walk screen and for
   the contacts): "Home", the address from the search bar, or "Your pin on the map". The "Set your
   check-in" screen no longer has its own place picker. A route that runs for more than 70% along one already shown is
   left out (`routes.ts`), because testers saw routes that differ in a street or two as no real
   choice (_Assumption:_ 70%, to check again with users). So sometimes only one or two routes are
   shown.

3. A list shows the recommended route first, considering reports and the detour limit below.
   The existing **Most street lights** and **Fastest** labels still describe those properties. Choosing a route closes the list and leaves a short bar with
   **Other routes**.
4. Press and hold the map (right-click on a laptop) to report a **broken street light**. The app
   looks up the nearest light in the register, so one tap reports it.

**During a walk** (`WalkMap.tsx`): the map shows the route that was on the Home map when the walk
started, with the destination pin, and the user's position. Press and hold reports a broken light
in the same way. A walk started without a route shows the map without one.

**The map follows the walker** (SCRUM-153, `WalkMap.tsx`, `moveCamera.ts`). In the guided walk
test, walkers could not find their arrow on the zoomed-out route and had to tap **My location**
after every few turns. Now the map shows the whole route only until the first position comes in,
then zooms in on the walker (zoom 17) and keeps them in the middle at every new position, at the
zoom they chose. Moving the map by hand stops following, so a walker can look ahead; **My
location** starts it again. A new route after a wrong turn does not zoom out while following, so
the arrow stays in view; the arrival label under the map is then never on top of it.

**Which way you face** (SCRUM-150, `useArrowDirection.ts`, `heading.ts`): on the walk map the
position is shown as an arrow, like in Google Maps: a purple circle with a white edge and a white
arrow inside that points the way the walker faces or walks, so they see at a glance whether they are
going the right way. A light purple ring beats around it, so it is clear the position is live. The
other maps show the same arrow; without a direction it points north. The purple is a deeper shade of the
route colour, following the Figma design. Decided on 3 Dec: the app asks for no extra permission, so
the arrow uses the best clue it has, in this order:

1. the compass, where the phone shares it without asking (Android);
2. the direction the GPS says the walker is moving in;
3. the direction of the last step of at least 5 m (_Assumption:_ shorter steps are mostly GPS
   noise);
4. before the first steps: along the route, towards its next point;
5. nothing known at all: north, like the top of the map.

iPhone only shares its compass after a tap and a "yes" (Apple's rule for every website). Decided on
3 Dec to ask once, but only when the walker wants it: on iPhone the walk map shows a button **Show
my direction** (`CompassButton.tsx`). One tap shows Apple's question; after a yes the arrow turns
with the phone, also when standing still, and the button disappears. After a no it stays away for
the rest of the walk, and the arrow keeps following the walking direction.
_Assumption:_ the arrow turns in steps of 5°, so small wobbles do not redraw the map all the time.

**The next turn** (SCRUM-151, `TurnBar.tsx`, `turns.ts`): a bar at the top of the walk map shows the
next step of the route, for example "In 100 m / Turn left / onto Willemstraat", with an arrow for
the kind of turn. The distance counts down along the route as the walker comes closer, and says
"Now" within 15 m. The route planner sends only the kind of turn, the street name, the point on
the route where it is and, for a roundabout, which exit to take (`turnsFromSegments` in
`planRoute.ts`). The sentences are written by the app, so they can be translated later. A screen
reader reads the turn out when it changes, not every step of the countdown.

A turn onto a path without a name used to say only "Turn left", and in the SCRUM-153 test a walker
stopped because two paths went left. Such a turn now names the next street the route goes onto,
for example "Turn left / towards Imkerstraat" (`streetAfter` in `turns.ts`). Without a later
street it stays "Turn left".

When the walker is more than 50 m from the route (the same rule as for a new route, see below), the
bar says "You are off the route" instead of a turn, because that turn would be for a street they
are not on. It shows the turns again once they are back on a route, the old one or a new one.

- _Assumption:_ a turn stays in the bar until the walker is 10 m past it, so GPS that lags a little
  does not skip it.
- _Assumption:_ between two GPS positions a walker moves less than 150 m forward, and GPS puts them
  at most 30 m back. The app looks for the walker on that part of the route first
  (`useNextTurn.ts`), so a route that comes close to itself, such as up one street and back down the
  next, does not skip or repeat turns. When nothing there is within 50 m (after a long gap in GPS),
  it takes the nearest part of the whole route.
- _Assumption:_ the distance is rounded to 10 m below 100 m, to 50 m below 1 km, and to 0.1 km
  after that, like most navigation apps.
- A new route during the walk brings its own turns. A walk without a route, or a route planned
  before this change, shows no bar.

**A new route when the walker leaves the planned one** (`reroute.ts`, `useReroute.ts`). The phone
compares each new GPS position with the route. When the walker is clearly away from the route for a
short while, the app asks `plan-route` for a new route from where the walker is now to the end of
the old route, and switches to it straight away, without asking. It takes the quickest of the
planner's routes and does not offer a choice or count street lights: after one wrong turn that
route usually leads back to the planned one at the next corner, and a new "best lit" choice after
every turn could send the walker around in circles (decided on 30 Nov). A notice at the top of the
map says why (SCRUM-14). In the SCRUM-153 test walkers did not read the long reason while walking
and nobody closed it, so it now starts as one short line, for example "New route · 3 min longer",
that closes by itself after 8 seconds (_Assumption:_ long enough for one line, to check in the
retest). **Why?** shows the full reason ("You left the planned route, so here is the quickest way
from where you are. It takes 3 minutes longer than planned.") and keeps it open until the walker
closes it. "Could not find a new route" has no short form and stays until closed. The arrival time
under the map is then counted from the moment of the new route.

If the new route takes longer than the rest of the old one, and the walker would now arrive at
least 2 minutes after the check-in time, the "Running late?" sheet opens with the title "Your new
route takes longer" and the same suggestion rule (see "Running late?" in
[backend.md](backend.md)). The time only changes when the walker confirms. When another sheet is
already open, it keeps its own question. When the old walking time is not known, the usual
"Running late?" decides instead. "Keep my time" here does not stop the usual "Running late?" later.

The numbers, all _Assumptions_ to check in the test walk (SCRUM-153):

- **Off the route** is more than **50 m** from the route line. The line runs along the middle of
  the street, the far pavement of a wide road is about 15 m off, and GPS in a city is often 20 m
  out. 50 m is about the next street.
- Only positions with an accuracy of **30 m** or better count. A vaguer one changes nothing either
  way.
- The walker must be off the route for **20 seconds** (about 25 m of walking), so one GPS jump does
  not change the route. A position back on the route starts the count again.
- After a new route, or a failed try, the app waits **1 minute** before it asks again. A failed try
  says "Could not find a new route" and leaves the old route on the map.
- A new route starts on the nearest street. When the walker is more than 50 m from it (a big
  square, a car park), the app waits until they reach the new route before it asks again.
- Within **100 m** of the end there is no new route: the walker may cross a courtyard to the door.

The walk screen is kept calm, like a navigation app: the map takes most of the screen, and the
panel under it shows the timer, the destination and **I'm home**. Extra-time controls and Cancel
walk are one tap away behind **More options** (SCRUM-149), and open by themselves from the last 5
minutes on. The yellow **Report** button on the map opens the report form for the spot where the user is (SCRUM-96, see "Place reports" below).

The street lights themselves are not drawn on the map; they only count for the routes. Only lights
someone reported as broken are drawn, with a red icon. Tapping one shows the street, how long ago it
was reported ("2 hours ago") and a button **It works again**.

The map credits ("i") sit bottom left and are closed when the map opens. They cannot be removed:
the licence of the OpenStreetMap data asks for them to be on the map.

## How a route is scored

Code: `lamps.ts`, `routeChoice.ts`, `geometry.ts`.

- A street light counts for a route when it stands within **5 m** of it. _Assumption:_ a wider
  reach also counted lamps on a busy road next to the walking route; with 3 m most lamps on normal
  streets dropped out, because a route often follows the middle of the road.
- Two lamps at exactly the same spot (the register has some) count once.
- A light reported as broken does not count.
- A light the municipality switches off at night does not count either (see "Lamps at night"
  below).
- Per route the app shows the number of lights, the lights per km and the **longest gap between
  lights**, from the start, between lamps and to the end. For the gap (and the dark stretches
  below) a working light within **20 m** also counts, so the lights across a wide road close a gap.
  The number of lights and the lights per km keep the 5 m reach, so a parallel road does not make a
  route look better lit.
- **Most street lights** is the route with the most lights per km; on a tie, the shortest gap.

The register says where lamps stand, not whether they are on. The app says "registered street
lights" and never that a light is on.

### Safety score

The rules follow Andrejs Dvoskins's research, _Weighing reports and limiting detours in the
route choice_ (SCRUM-159). They are implemented in `routeReports.ts` and `routeChoice.ts`.
_Assumption:_ the proposed points, three-hour window, three-report cap, three-point margin and
detour limits still need validation with three users, as the research recommends.

| Category                       | Points | Lifetime                                 |
| ------------------------------ | ------ | ---------------------------------------- |
| Suspicious or unsafe situation | 10     | 24 hours                                 |
| Dark or unlit area             | 3      | 30 days                                  |
| Other hazard                   | 2      | 7 days                                   |
| Quiet / empty                  | 1      | 7 days                                   |
| Broken light                   | 0      | Already excluded from the lighting count |

A place report counts equally anywhere within 100 m of the route, because its spot is rounded.
The first three hours count fully, then the weight falls linearly to zero at the category's
expiry. Expired, invalid and future-dated reports do not count. The three strongest reports per
category count, so input order cannot change the score and a burst of reports has limited effect.
There is no confirmation field in the current report data, so confirmation is not inferred.

Only routes within **both 25% and five extra minutes** of the fastest returned route may be
suggested. The comparison uses seconds, before display rounding. Longer routes and the fastest
route remain visible and selectable. Among eligible routes, recent unsafe-situation reports are
avoided when any eligible route avoids them, as SCRUM-31 requires. Of the remaining routes, find
the lowest report score; routes less than three points above it compete on lighting (most
registered lamps per km, then shortest dark gap). A difference of exactly three points counts.
This comparison with the minimum makes the result independent of pairwise sorting order.

The recommended card explains an avoided report, for example “Avoids a spot reported 20 minutes
ago · 2 min longer”. Every route with a report from the last three hours shows “1 recent report
on this route” (or the plural). If the alternatives cannot avoid it within the limit, an available
route stays suggested with this warning. No avoidance is claimed without a returned alternative.
Older, unexpired reports can still affect the score with reduced weight.

The existing routing service already requests alternatives; no additional provider or requests
are needed. Scores use reports already loaded by the map. Report ages update every minute; recommendations are recalculated only when the routes or
loaded reports change. Passing time alone does not switch the map's route or reorder cards.
Reports keep the existing five-minute refresh. Only an explicit manual selection is preserved
when reports refresh or a broken light causes replanning. If that chosen route is missing from
the new answer, the recommendation is used again. The avoidance explanation names an unsafe
report first, then the report with the greatest remaining weight, then the newest on a tie. All scoring happens on the phone; no report spots or extra location data are
sent to the routing service, and no new data is stored. The timer, SOS controls and card styles
are unchanged. Scores describe a route and reports, never a neighbourhood; no reports never means
“safe”. Quiet remains disabled until its existing migration is applied.

#### One number per route from the server

`plan-route` also sends back a `safetyScore` for each route: the registered lamps per km, minus the
report points of the route (same points, fading and three-per-category cap as above). For example,
40 lamps per km with one fresh unsafe report nearby gives 30. When the lamps or the reports cannot
be loaded, the score is `null` and the route is still shown.

_Assumption:_ subtracting report points from lamps per km mixes two units. It is a first version,
to discuss with the team before the score is shown to users or used for the recommendation.

For now nothing on the live site uses this number: only `npm run dev` shows it on the route cards,
to try it out. The recommendation above still uses the scoring on the phone. The server code is in
`supabase/functions/plan-route/routeSafety.ts` (points) and `safetyData.ts` (loading lamps and
reports). `lighting.ts` there is a copy of the lamp counting in `lamps.ts`, because the Supabase
editor cannot import from other folders; `lighting.test.ts` fails when the two stop agreeing.

### Dark stretches

A **dark stretch** is a piece of the route of more than **50 m** without a working light within
**20 m**, also at the start or the end (_Assumption:_ 50 m, to check again with users). Each route
card shows a tag such as "2 dark stretches" with a moon. On the map, the dark stretches of the
chosen route are drawn as a dark line over the route with the same moon in the middle of each, so
the shape tells them apart and not only the colour. They are shown at every hour, so a walker can
plan in daylight for a walk home after dark. The walk screen does not show them: it only keeps the
route's line.

Why 20 m and not 5 m: on wide roads the lamps stand in turns on both sides, so half of them are
10-20 m from someone on the far sidewalk. We measured 56 planned routes (132 km) across
Eindhoven. With 5 m, half of the walked length was marked dark, also on streets that are lit. With
20 m, 18% is still dark, mostly park, canal and campus paths without a registered lamp. Beyond
20 m almost half of the extra lamps stood on another street. _Assumption:_ 20 m, to check on a walk
in the evening.

Private ground, such as the TU/e campus, has its own lighting that is not in the municipal
register, so its paths can show as dark while they are lit.

### Lamps at night

The register has a switching schedule per lamp (`schakelschema_lamp`), for example
`in15lux 100% - 22:00 50% - 7:00 100% - uit15lux`: on at dusk (15 lux) at full power, dimmed to 50%
from 22:00 to 7:00, off at dawn. What we found in November 2026, for all 58,507 lamps:

| How the lamp behaves at night                                            | Lamps  | Share |
| ------------------------------------------------------------------------ | ------ | ----- |
| Dimmed late at night, mostly to 50% from 22:00 to 7:00                   | 31,505 | 54%   |
| The same level all night                                                 | 24,330 | 42%   |
| 0% all night: in the register, but kept off                              | 2,305  | 3.9%  |
| Off for part of the night: at 21:30, 22:00, 23:00 or 00:00               | 109    | 0.2%  |
| Lit by day only (for example in a tunnel), or sports lighting on request | 89     | 0.2%  |
| Lit at 10%, brighter when someone moves                                  | 34     | 0.1%  |
| No schedule                                                              | 135    | 0.2%  |

What this changes (`isOffAtNight` in `lamps.ts`):

- The three rows of lamps that are off (0% all night, off for part of the night, day or sports
  only), about 2,500 lamps (4.3%), do not count for a route. They are not
  treated as broken: they are simply left out, like a lamp that is not there.
- Dimming does not change the score. A dimmed lamp still gives light, and the dataset does not say
  how much a dimmed lamp still lights the pavement.
- A lamp that turns off at 00:00 is left out at every hour. _Assumption:_ most walks home that need
  this app are late; reading the time of the walk would make the score change during the evening.
- Motion-sensor lamps and lamps without a schedule still count.

## Outside services

| Service                                        | What for                                                  | Notes                                                                                      |
| ---------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| data.eindhoven.nl, `data-openbare-verlichting` | The register of street lights                             | Asked per route, in rectangles of about 250 m along it                                     |
| OpenRouteService (HeiGIT), via `plan-route`    | Walking routes, plus one cycle route                      | Free plan with a key. Asked by our Edge Function, never by the phone; see backend.md       |
| tiles.openfreemap.org                          | The base map (the "liberty" style, on OpenStreetMap data) | Free, no key. A raster and a dark style were tried in the prototypes; this one looked best |
| api.pdok.nl, Locatieserver (Kadaster)          | The search bar: addresses, streets and postcodes          | Free, no key, made for search-as-you-type. Only places in Eindhoven are asked for          |

The search waits until the user stops typing for 300 ms (_Assumption_), so it does not send a
request for every key. Shops and cafés cannot be found: the register holds addresses only.

The cycle route is offered because it often follows bigger, better lit roads. Its walking time is
worked out at 5 km/h (_Assumption_).

Every request for lamps gives up after 12 seconds and is tried once more (`fetchJson.ts`): the
municipality's services sometimes do not answer for half a minute. A route request is not tried
again; `plan-route` gives each OpenRouteService request 12 seconds itself.

## Broken-light reports

Reports are saved in the `reports` table in Supabase (SCRUM-92), so every signed-in user sees the
same broken lights. `brokenLights.ts` loads them when the map opens and saves a new report or "It
works again" straight away. A light can be reported once; anyone can say it works again. A report
disappears by itself after a time that depends on its category: 14 days for a broken light, 24
hours for an unsafe situation, up to 30 days for a dark area. See "How long a report stays" in
[backend.md](backend.md).

If the reports cannot be loaded, the map and the routes still work, counting every light as
working. If a report or "It works again" cannot be saved, the user sees "Could not save this".

Reports that testers made before SCRUM-92 were kept on their own phone (`localStorage`) and are not
moved to the table.

## Place reports

Made with the **Report** button during a walk (`src/features/reports/`): one of four categories
(broken or flickering light, dark or unlit area, suspicious or unsafe situation, other hazard).
Unsafe and Other then ask for an optional reason from a short list (see "Reports" in
[backend.md](backend.md)); there is no free-text note. After sending, the sheet closes and a banner at
the top ("Unsafe report added · Being followed") offers **Undo report** for 2 seconds. The report
is only sent after that: a report has no owner on the server, so it cannot be taken back once it
is sent. A report that was not undone is never lost: a second report sends the first one at once,
and leaving the map, hiding the app or closing it sends it straight away. On the walk map the
banner sits with the other notices at the top, so it does not cover them. Decided on 4 Nov: they are shown on both maps (Home and the walk) to every
signed-in user, earlier than SCRUM-8 planned (it waited for SCRUM-10).

On the map each report is a round icon in the colour of its category, with its own picture, inside
a soft circle of about 60 m. The circle is there because the spot is rounded: it shows the area,
not where the reporter stood. Tapping the icon shows only the category and how long ago it was
reported ("yesterday"). Who reported it is not even stored (see
"Reports" in [backend.md](backend.md)). A new report appears on the map as soon as it is saved.

Only broken lights are red: a broken-light report from the form uses the same red and bulb as a
lamp reported on the map, because it is the same problem. Unsafe situations are amber, quiet places
lilac, dark areas indigo and other hazards grey. The picture differs too, so colour is never the
only difference.

A user test with 3 people (SCRUM-93, SCRUM-129) showed two problems, fixed here: the two light
categories were mixed up, and the red markers could not be told apart. The light categories now say
the cause: "there is a lamp, but it is broken" against "no lamp is broken, there are too few lamps".

## Recent reports

A **Recent reports** button lists the reports of the last 3 hours (place reports and broken lights)
that are within 300 m of the user or 100 m of the route, newest first. It is shown only while routes
are planned and during a walk, as a small button at the top right of the map; the list opens below
it, over the map. In the planner it uses the route that is shown on the map. Each item says the
category, how long ago it was reported and whether it is near the user or the route; tapping it
moves the map there and opens the same info sheet as tapping the icon on the map. The filter is in
`recentReports.ts`; the hours and distances are assumptions and are marked as such there.

Without a location and without a route there is nothing to search near, so the list asks the user
to turn on their location instead of saying there are no reports. The reports are fetched again
every 30 seconds, when the list is opened and when the phone is unlocked, so a report someone else
made during the walk shows up within half a minute, or at once when the walker opens the list
(Assumption: 30 seconds keeps the requests few enough; `useRecentReports.ts`).

## Privacy

- The compass direction is only used to turn the arrow on the walker's own map. It is never stored
  or sent anywhere.

- The user's position is drawn on the map and used as the start of a route. To plan a route, the
  start and the destination are sent to our `plan-route` Edge Function, which asks
  OpenRouteService. Nothing else about the user is sent, and neither the map nor the function
  stores the position. This is written down in [backend.md](backend.md) as well.
- What the user types in the search bar goes straight from the phone to PDOK, without anything
  about the user. PDOK does see the phone's internet address, like every website does.
- The saved home (address and spot) is kept on this phone only (`savedHome.ts`, `localStorage`) and
  never sent to our server. Decided on 11 Nov: a home address is too personal for the shared
  database, and the app only needs it on the phone. On a new phone the user sets it again. **Change
  home → Remove saved home** deletes it. A walk home sends only the word "Home" as its destination.
- During a walk, the positions are only compared with the route on the phone. No walked track is
  kept or sent. Only when the walker has left the route is one position sent, the current one, with
  the end of the route, to `plan-route` for a new route. Like on Home, the function does not store
  it. The new route replaces the old one on the phone.
- The new route is also sent to the contacts with `share_walk_route`, so they see the way the walker
  is coming now (decided on 30 Nov). Its start is where the walker was when they left the route, so
  the contacts can tell roughly where the walker was at that moment. See "The contact's view" in
  [backend.md](backend.md).
- The route of a running walk is kept on the phone (`walkRoute.ts`), so the walk screen can show it
  after the app was closed. It includes the start, which is often where the user was, and the turns
  with their street names. It is erased
  when the user leaves the "You're home" screen. A walk that is never checked in keeps it
  until the next walk replaces it.
- The same route, without the walking time, is also sent to the server when the walk starts, so the
  walk's contacts see it while the walk is on the way (`share_walk_route`, see "The contact's view"
  in [backend.md](backend.md)). The server erases it when the walk ends or becomes overdue.
- A broken-light report holds the lamp's number, spot and street, and the time of the report.
  Other users never see who reported it, and the spot is the lamp's, not where the user was.

## Testing

MapLibre needs a real browser with WebGL, so the tests replace the map with a stand-in
(`RoutePlanner.test.tsx`) and test the logic on its own (`lamps.test.ts`, `routes.test.ts`,
`geometry.test.ts`, …). Check the map itself in the browser and on a phone.

## Day design and timer setup

The day design uses the same green actions, rounded white cards and compact text on Home,
the route panel and the timer setup screen. The route panel can be collapsed with its handle:
tap it, or swipe it down or up. Only the handle takes the swipe, so scrolling the route list
never closes the panel. The panel follows the thumb and slides open and closed (no animation
with "reduce motion" on). The Home, Contacts and Account navigation stays visible while
planning.

During a walk the panel stays small, like Google Maps during navigation, so the map keeps most of
the screen: the time left and **I'm home** on one row, then where the walk goes and when to check
in, with **More options** next to it. That button shows the +5/+10/+15 buttons and **Cancel walk**
as a red text button, so red stays for SOS. Decided on 7 December 2026 to put them one tap away
instead of always showing them, for a bigger map. From the last 5 minutes on they open by
themselves, because extra time is what the walker may need then. Who is watching, "Location is
off" and the reminders always stay in view. The "Cancel this walk?" question is placed on the page
itself, so it stays open when the options close.

When the planned arrival is after the check-in time, the panel says so ("You will arrive about
2 min after your check-in time.") and opens the extra-time buttons (SCRUM-153). In the test the
screen showed "Arrival 11:08" next to "Check in by 11:06" without any question, because "Running
late?" waits until the arrival is at least 2 minutes late, and the walker worried about a false
alarm. _To decide with the group:_ whether this line stays, or the 2-minute rule changes instead.

The chosen route supplies the timer setup screen with its duration and distance. Walking time
is rounded up to a whole minute consistently in route cards, estimated arrival and the initial
timer. The user can add time with the stepper, quick choices or the slider under **Adjust with
slider**. The server still sets the real deadline when the user starts the walk.

Coloured subtitles use approximate place reports within 100 m of each route. Exact broken-light
marks use the same 5 m corridor as registered lamp ranking, so a lamp on a neighbouring street
does not label the route. Assumption: 100 m accounts for rounded place-report coordinates. No report does not mean a route is safe, quiet or lit.
Quiet / empty remains unavailable until the prepared migration is applied by the team.

Report icons have a 44 px tap target. When several markers share that target, a short list lets
the user choose which report to open instead of always opening the top broken-light marker.

The shared day foundations also apply to authentication, Activity, invitations, the followed-walk
view, arrival and overdue screens, and modal sheets. Screen-specific status colours remain for
warnings and errors. Repeated action instructions are removed; permission reasons are collapsed,
while cancellation consequences and last-location notices remain visible.
