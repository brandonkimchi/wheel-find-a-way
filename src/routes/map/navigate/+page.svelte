<script lang="ts">
	// 2A. Map View (Navigating) — pick a destination, get a real OneMap cycling
	// route, and see nearby LTA bike-parking you can re-route to.
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { getRoute, toMapRoute } from '#lib/services/routes.ts';
	import {
		Bike,
		Bookmark,
		Flag,
		Flame,
		MapPin,
		OctagonAlert,
		ParkingSquare,
		Circle,
		Pause,
		Play,
		X,
		ChevronLeft,
		ChevronRight,
		Settings,
		Square,
		TriangleAlert,
		TreePine
	} from '@lucide/svelte';
	import Panel from '#lib/components/Panel.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import RecentItem from '#lib/components/RecentItem.svelte';
	import Button from '#lib/components/Button.svelte';
	import HazardBadge from '#lib/components/HazardBadge.svelte';
	import HazardPhoto from '#lib/components/HazardPhoto.svelte';
	import { PRESET_DESTINATIONS } from '#lib/mocks/places.ts';
	import {
		byFewestRoads,
		fetchRoute,
		fetchRouteOptions,
		routingError
	} from '#lib/services/routing.ts';
	import { searchPlaces } from '#lib/services/search.ts';
	import {
		popularSpots,
		recentPlaces,
		recordVisit,
		type PopularSpot,
		type RecentPlace
	} from '#lib/services/places.ts';
	import { navSettings } from '#lib/stores/navSettings.svelte.ts';
	import { fetchBikeParking } from '#lib/services/bikeParking.ts';
	import {
		cumulative,
		distance,
		formatDistance,
		formatDuration,
		lineOverlap,
		nearestIndex,
		pointAhead
	} from '#lib/geo.ts';
	import {
		answerHazard,
		deleteHazard,
		hazardsOnRoute,
		describeHazards,
		kindInfo,
		kindLabel,
		kindNoun,
		OBSTRUCTION_KINDS,
		type Hazard
	} from '#lib/services/hazards.ts';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { hazards } from '#lib/stores/hazards.svelte.ts';
	import { maneuverIcon } from '#lib/map/maneuverIcon.ts';
	import { location } from '#lib/stores/location.svelte.ts';
	import { mapView } from '#lib/stores/mapView.svelte.ts';
	import { ride, saveRecording } from '#lib/stores/ride.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import type { LngLat, Place, Route } from '#lib/types.ts';

	let query = $state('');
	let planning = $state(false);
	/** the destination we planned a route to (null = idle, showing search) */
	let destination = $state<Place | null>(null);
	/** Route Selection: several routes on offer, waiting for Confirm */
	let choosing = $state(false);
	/** the routes as the server returned them, before any "avoid roads" ordering */
	let offered: Route[] = [];
	let showSettings = $state(false);
	/** OneMap place search results for what's typed */
	let results = $state<Place[]>([]);

	// Search places as you type, after a short pause.
	$effect(() => {
		const q = query.trim();
		if (q.length < 2) {
			results = [];
			return;
		}
		const t = setTimeout(() => {
			searchPlaces(q)
				.then((r) => {
					if (query.trim() === q) results = r;
				})
				.catch((e) => console.error('Place search failed:', e));
		}, 300);
		return () => clearTimeout(t);
	});

	/** your recent destinations (from your account) */
	let recents = $state<RecentPlace[] | null>(null);
	const recent = $derived(
		(recents ?? []).filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
	);

	/** Popular Spots, shown instead of Recent after tapping the chip */
	let popular = $state<PopularSpot[] | null>(null);
	let showPopular = $state(false);

	function loadRecents() {
		recentPlaces()
			.then((r) => (recents = r))
			.catch((e) => {
				console.error('Recent places failed to load:', e);
				recents = [];
			});
	}

	$effect(() => {
		if (auth.ready) loadRecents();
	});

	async function togglePopular() {
		showPopular = !showPopular;
		if (!showPopular) return;
		popular = null;
		try {
			popular = await popularSpots(startPlace().coord);
		} catch (e) {
			console.error('Popular spots failed to load:', e);
			popular = [];
		}
	}

	/** Where the ride starts: live GPS if we have it, else the demo origin. */
	function startPlace(): Place {
		return location.bestPlace;
	}

	/** Look up a typed query against the recent places and preset destinations. */
	function resolveQuery(q: string): Place | null {
		const needle = q.trim().toLowerCase();
		const recentMatch = recents?.find((p) => p.name.toLowerCase().includes(needle));
		if (recentMatch) return { name: recentMatch.name, coord: recentMatch.coord };
		return PRESET_DESTINATIONS.find((p) => p.name.toLowerCase().includes(needle)) ?? null;
	}

	/**
	 * Where to tell the router to steer around a hazard. A report made right where
	 * the rider stands would fence in the start point (the router then finds no
	 * route at all), so such a spot is pushed ~80 m ahead along the line instead.
	 */
	const ON_TOP_M = 70;
	function avoidSpot(line: LngLat[], h: Hazard, from: LngLat): LngLat {
		const at: LngLat = [h.lng, h.lat];
		return distance(at, from) < ON_TOP_M ? pointAhead(line, at, 80) : at;
	}

	/** Reported closures/construction/hazards lying on any of these routes (each once). */
	function blockingOn(routes: Route[]): Hazard[] {
		// plain Set: local bookkeeping for one call, nothing reactive reads it
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const seen = new Set<string>();
		return routes.flatMap((r) =>
			hazardsOnRoute(r.coordinates, hazards.list).filter((h) => {
				if (!OBSTRUCTION_KINDS.has(h.kind) || seen.has(h.id)) return false;
				seen.add(h.id);
				return true;
			})
		);
	}
	const blockingCount = (r: Route | null) => (r ? blockingOn([r]).length : 0);

	/**
	 * Plan to `dest`. If the routes on offer pass reported obstructions, also ask
	 * for routes that steer around them, so the rider can choose to avoid them.
	 * `again` = re-planning the same destination (e.g. "Avoid them"): don't count
	 * it as another visit.
	 */
	async function planTo(dest: Place, again = false) {
		planning = true;
		destination = dest;
		choosing = false;
		lastRoutedParking = null;
		mapView.parking = [];
		mapView.selectedParking = null;
		try {
			const from = startPlace();
			offered = await fetchRouteOptions(from, dest);
			if (!offered.length) throw new Error('No routes returned');
			if (offered[0].source === 'mock') {
				// only reachable on a dev machine: the live site refuses demo routes
				toast.show('Showing a demo route (live routing unavailable)');
			}
			// remember it for Recent (and, in total, Popular Spots)
			if (!again) {
				recordVisit(dest, offered[0])
					.then(loadRecents)
					.catch((e) => console.error('Saving recent place failed:', e));
			}

			// Fresh reports along the way, then a detour option for anything blocking.
			await hazards.loadFor(offered.flatMap((r) => r.coordinates));
			const blocking = blockingOn(offered);
			if (blocking.length) {
				try {
					const detours = await fetchRouteOptions(
						from,
						dest,
						blocking.map((h) => avoidSpot(offered[0].coordinates, h, from.coord))
					);
					for (const d of detours) {
						const fresh = offered.every((o) => lineOverlap(d.coordinates, o.coordinates) < 0.8);
						if (d.detour && fresh) offered.push(d);
					}
					if (!offered.some((r) => blockingCount(r) === 0)) {
						toast.show('No route avoids the reported hazards — they are marked in red', 3500);
					}
				} catch (e) {
					console.error('Detour planning failed:', e);
				}
			}

			const ordered = navSettings.avoidRoads ? byFewestRoads(offered) : offered;
			if (ordered.length > 1) {
				// Route Selection: show them all, first one selected, wait for Confirm.
				mapView.setAlternatives(ordered);
				choosing = true;
			} else {
				mapView.confirmAlternative();
				mapView.setRoute(ordered[0], true);
			}
			await loadParking(dest);
		} catch (e) {
			console.error('Routing failed:', e);
			toast.show(routingError(e, 'Could not plan a route — please try again'));
			destination = null;
		} finally {
			planning = false;
		}
	}

	/** How many reported hazards a route passes (the same ones drawn red on the map). */
	const hazardCount = (r: Route | null) =>
		r ? hazardsOnRoute(r.coordinates, hazards.list).length : 0;
	/** …and what they are: "1 closure and 2 hazards". */
	const hazardText = (r: Route | null) =>
		r ? describeHazards(hazardsOnRoute(r.coordinates, hazards.list)) : '';

	/**
	 * The reports a route passes, in the order you'd meet them, each with how far
	 * along the route it is (metres). Lets the route screens say what each one is
	 * in the reporter's words, so you can judge a route before you pick it.
	 */
	function hazardsAlong(r: Route | null): { h: Hazard; at: number }[] {
		if (!r || r.coordinates.length < 2) return [];
		const line = r.coordinates;
		const cum = cumulative(line);
		return hazardsOnRoute(line, hazards.list)
			.map((h) => ({ h, at: cum[nearestIndex(line, [h.lng, h.lat])] }))
			.sort((a, b) => a.at - b.at);
	}
	/** most reports to spell out on one route-choice row before "+N more" */
	const CHOICE_HAZARDS_MAX = 3;

	/** Bike parking around the destination, if the setting is on (non-fatal if it fails). */
	async function loadParking(dest: Place) {
		if (!navSettings.showParking) {
			mapView.parking = [];
			mapView.selectedParking = null;
			return;
		}
		try {
			mapView.parking = await fetchBikeParking(dest.coord);
			mapView.selectedParking = null;
		} catch (e) {
			console.error('Bike parking lookup failed:', e);
			mapView.parking = [];
		}
	}

	/** Keep the selected route and continue to the planned-route view. */
	function confirmRoute() {
		mapView.confirmAlternative();
		choosing = false;
	}

	function setAvoidRoads(on: boolean) {
		navSettings.avoidRoads = on;
		navSettings.save();
		if (!choosing) return;
		// Re-order the offered routes, keeping the same one selected.
		const current = mapView.route;
		const ordered = on ? byFewestRoads(offered) : offered;
		mapView.alternatives = ordered;
		mapView.alternativeIndex = Math.max(0, ordered.indexOf(current!));
	}

	function setShowParking(on: boolean) {
		navSettings.showParking = on;
		navSettings.save();
		if (destination) loadParking(destination);
	}

	/** "Mostly paths & PCN", "Half on roads"… from the provider's road share. */
	function pathsLabel(r: Route): string | null {
		if (r.roadShare == null) return null;
		const paths = Math.round((1 - r.roadShare) * 100);
		return `${paths}% on paths & park connectors`;
	}

	/** The offered route with the least riding on roads (when any route reports it). */
	const bestForPcn = $derived.by(() => {
		const known = mapView.alternatives.filter((r) => r.roadShare != null);
		if (known.length < 2) return null;
		return known.reduce((a, b) => (b.roadShare! < a.roadShare! ? b : a));
	});

	/** Index we last computed a parking reroute for, so we don't refetch it. */
	let lastRoutedParking: number | null = null;

	/** Re-route from the current start to a chosen parking spot. */
	async function routeToParking(index: number) {
		const spot = mapView.parking[index];
		if (!spot) return;
		lastRoutedParking = index;
		planning = true;
		// rerouting to parking ends any route choice in progress
		choosing = false;
		mapView.confirmAlternative();
		try {
			const route = await fetchRoute(startPlace(), {
				name: spot.description,
				coord: spot.coord
			});
			// Reroute → keep the rider's current zoom/position (no viewport fit).
			mapView.setRoute(route, false);
			toast.show(`Routing to ${spot.description}`);
		} catch (e) {
			console.error('Re-route failed:', e);
			toast.show(routingError(e, 'Could not route to that spot'));
		} finally {
			planning = false;
		}
	}

	// Selecting a parking spot — from the panel list OR by tapping its map
	// marker — reroutes to it. Tracking lastRoutedParking means a map tap and a
	// list tap for the same spot only fetch once, and the null reset is ignored.
	$effect(() => {
		const sel = mapView.selectedParking;
		if (sel == null) {
			untrack(() => (lastRoutedParking = null));
			return;
		}
		// untrack so only selectedParking is a dependency — updating the parking
		// list or route inside routeToParking must not re-trigger this effect.
		untrack(() => {
			if (sel !== lastRoutedParking) routeToParking(sel);
		});
	});

	function onSubmit(v: string) {
		const dest = results[0] ?? resolveQuery(v);
		if (dest) planTo(dest);
		else if (v.trim()) toast.show(`No place found for “${v.trim()}”`);
	}

	// ── Navigation mode ──────────────────────────────────────────────────────
	/** The step the rider is currently on, derived from progress along the line. */
	const currentStepIndex = $derived.by(() => {
		const route = mapView.route;
		if (!route) return 0;
		const p = mapView.progressIndex;
		// Last step whose startIndex we've already reached.
		let i = 0;
		for (let s = 0; s < route.steps.length; s++) {
			if (route.steps[s].startIndex <= p) i = s;
			else break;
		}
		return i;
	});
	const currentStep = $derived(mapView.route?.steps[currentStepIndex] ?? null);

	// ── "Is the hazard still there?" ─────────────────────────────────────────
	/** ask about someone else's report once we're this close (metres) */
	const ASK_WITHIN_M = 80;
	let asking = $state<Hazard | null>(null);
	/** metres ahead along the route, when the question is about a report on it; else null */
	let askingAhead = $state<number | null>(null);
	let thanked = $state(false);
	/** hazards already asked about this visit (answered or not) */
	// plain Set on purpose: it's bookkeeping, nothing on screen depends on it
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const asked = new Set<string>();

	$effect(() => {
		const p = location.position;
		if (!mapView.navigating || !p || asking || thanked || obstruction) return;
		const near = hazards.list.find(
			(h) =>
				h.user_id !== auth.user?.id &&
				!hazards.answered.has(h.id) &&
				!asked.has(h.id) &&
				distance(p, [h.lng, h.lat]) < ASK_WITHIN_M
		);
		if (near) {
			asked.add(near.id);
			askingAhead = null;
			asking = near;
		}
	});

	async function answer(stillThere: boolean) {
		const h = asking;
		if (!h) return;
		asking = null;
		hazards.markAnswered(h.id);
		const line = mapView.route?.coordinates;
		if (stillThere && line && hazardsOnRoute(line, [h]).length) {
			// Still blocking the way you're riding: now offer to go around it.
			confirmed = true;
			obstruction = h;
		} else {
			thanked = true;
			setTimeout(() => (thanked = false), 2500);
		}
		try {
			await answerHazard(h.id, stillThere);
			// "No" may take it off the map
			if (!stillThere) hazards.refresh();
		} catch (e) {
			console.error('Answer failed:', e);
		}
	}

	/** Begin the ride: nav mode, tilted follow-camera, big arrow marker. */
	function startNavigation() {
		if (!mapView.route) return;
		mapView.startNavigation();
		// a new ride: reports on the route are asked about again
		dismissed.clear();
		asked.clear();
		obstruction = null;
		// "Record route" setting: the ride records itself from the moment you start.
		if (navSettings.autoRecord && !ride.recording) {
			ride.start();
			toast.show('Recording your ride');
		}
		// Fresh reports along the whole route, so the warning doesn't rely on what
		// happened to be loaded when the map opened.
		hazards.loadFor(mapView.route.coordinates);
		// Simulate ride: replay the route line as fake GPS so you can demo from a chair.
		if (navSettings.simulate) location.startMock(mapView.route.coordinates);
	}

	// While riding, re-check for new reports along the route every 30 s.
	$effect(() => {
		if (!mapView.navigating) return;
		const t = setInterval(() => {
			const line = mapView.route?.coordinates;
			if (line) hazards.loadFor(line);
		}, 30_000);
		return () => clearInterval(t);
	});

	/** End the ride and return to the planned-route view. */
	function endNavigation() {
		mapView.stopNavigation();
		obstruction = null;
		// A simulated rider stays where the ride ended, so a recording can be stopped there.
		if (navSettings.simulate) location.stop();
	}

	// ── Arrival ──────────────────────────────────────────────────────────────
	/** this close (metres) to the end of the route counts as arrived */
	const ARRIVE_WITHIN_M = 30;
	const arrived = $derived.by(() => {
		const route = mapView.route;
		const p = location.position;
		if (!mapView.navigating || !route || !p) return false;
		const end = route.coordinates.at(-1);
		return (
			!!end &&
			(distance(p, end) < ARRIVE_WITHIN_M || mapView.progressIndex >= route.coordinates.length - 1)
		);
	});

	/** Arrived with a recording running: stop it, save it, and open the saved ride. */
	async function finishRide() {
		endNavigation();
		if (!ride.recording) return;
		const finished = ride.stop();
		if (finished.demo) location.startGps();
		const id = await saveRecording(finished);
		if (id) await goto(resolve('/map/routes/[id]', { id }));
	}

	// ── Obstruction ahead: "still there?" first, then reroute ────────────────
	// One report used to mean up to three cards: "reroute?" at 400 m, "still
	// there?" on passing it, then "reroute?" again after a Yes. Now the order is
	// the natural one: ask whether it's still there, and only offer the reroute
	// if it is. A No ends it with a thank-you.
	/**
	 * Ask about a closure this far ahead along the route (metres): close enough
	 * to see it and answer, with a little room left to turn off.
	 */
	const ASK_AHEAD_M = 100;
	/** a hazard just behind the rider still counts (GPS lag) */
	const AVOID_BEHIND_M = 20;
	/** the obstruction the reroute card is about right now */
	let obstruction = $state<Hazard | null>(null);
	/** the card came from answering "Yes, still there" */
	let confirmed = $state(false);
	let bypassing = $state(false);
	/** obstructions the rider chose to ignore this ride */
	// plain Set on purpose: bookkeeping only, nothing on screen depends on it
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const dismissed = new Set<string>();

	/**
	 * Closures, construction and hazards on the route within ASK_AHEAD_M of the
	 * rider: ask if it's still there. Asked once per ride, even if you answered on
	 * an earlier ride, because this is also the only way to the reroute card.
	 */
	$effect(() => {
		const route = mapView.route;
		const p = location.position;
		const from = mapView.progressIndex;
		if (!mapView.navigating || !route || !p || arrived) return;
		if (obstruction || asking || thanked) return;
		const line = route.coordinates;
		if (line.length < 2) return;
		const cum = cumulative(line);
		const aheadOf = (h: Hazard) => cum[nearestIndex(line, [h.lng, h.lat])] - cum[from];
		const next = hazardsOnRoute(line, hazards.list).find((h) => {
			if (!OBSTRUCTION_KINDS.has(h.kind) || dismissed.has(h.id) || asked.has(h.id)) return false;
			// your own report: you already know it's there
			if (h.user_id === auth.user?.id) return false;
			const ahead = aheadOf(h);
			return ahead >= -AVOID_BEHIND_M && ahead <= ASK_AHEAD_M;
		});
		if (next) {
			asked.add(next.id);
			askingAhead = Math.max(0, aheadOf(next));
			asking = next;
		}
	});

	/**
	 * You just reported something blocking the path while a route is on the map
	 * (planned or riding it): offer to reroute now.
	 */
	$effect(() => {
		const own = hazards.justReported;
		if (!own || !mapView.route || obstruction) return;
		hazards.justReported = null;
		if (OBSTRUCTION_KINDS.has(own.kind) && !dismissed.has(own.id)) {
			obstruction = own;
			ownReport = true;
		}
	});

	/** Undo on the report toast takes the prompt away with it. */
	$effect(() => {
		const gone = hazards.withdrawnId;
		if (gone && obstruction?.id === gone) obstruction = null;
	});

	/** the card is about the report you just made (so Keep going / Reroute offer Undo) */
	let ownReport = $state(false);

	$effect(() => {
		if (!obstruction) {
			confirmed = false;
			ownReport = false;
		}
	});

	// The map makes the pin a card is about stand out, so you can tell which one it means.
	$effect(() => {
		mapView.focusHazardId = obstruction?.id ?? asking?.id ?? null;
	});

	// While a card waits for an answer (reroute? still there?), a simulated rider
	// stands still so the choice can be made calmly. Released when the page leaves.
	$effect(() => {
		if (obstruction || asking) location.hold('card');
		else location.release('card');
		return () => location.release('card');
	});

	function ignoreObstruction() {
		const h = obstruction;
		const justReported = ownReport;
		if (h) dismissed.add(h.id);
		obstruction = null;
		// Your own report, kept: now the usual confirmation with a chance to undo.
		if (h && justReported) {
			toast.show('Reported. Other riders will see this.', 8000, {
				label: 'Undo',
				onclick: () => undoReported(h)
			});
		}
	}

	/** Take back the report you just made (Undo on the toast after Reroute / Keep going). */
	async function undoReported(h: Hazard) {
		try {
			await deleteHazard(h.id);
			hazards.withdrawn(h.id);
			toast.show('Report removed');
		} catch (e) {
			console.error('Undo failed:', e);
			toast.show('Could not remove the report — delete it under Profile → Reported hazards', 4000);
		}
	}

	/** Re-plan from here to the destination, steering around the obstruction. */
	async function bypass() {
		const h = obstruction;
		const route = mapView.route;
		const justReported = ownReport;
		if (!h || !route) return;
		bypassing = true;
		try {
			const from = startPlace();
			const options = await fetchRouteOptions(from, route.to, [
				avoidSpot(route.coordinates, h, from.coord)
			]);
			if (!options.length) throw new Error('No routes returned');
			const ordered = navSettings.avoidRoads ? byFewestRoads(options) : options;
			const detour = ordered[0];
			dismissed.add(h.id);
			obstruction = null;
			if (!detour.detour) {
				// Every option still goes past it: keep the current route rather than
				// swap to one that is no better. (The server flags routes that steered
				// clear; measuring here would fail, since a report made where the rider
				// stands is at 0 m from any route that starts there.)
				toast.show(
					`No way around the ${kindNoun(h.kind)} — every route goes past it. Ride carefully.`,
					3500
				);
				return;
			}
			asked.add(h.id); // off the new route, so don't ask if it's still there
			if (asking?.id === h.id) asking = null;
			// Keep navigating on the new line from where the rider is now.
			mapView.setRoute(detour, false);
			mapView.progressIndex = 0;
			hazards.loadFor(detour.coordinates);
			if (navSettings.simulate && mapView.navigating) location.startMock(detour.coordinates);
			toast.show(
				`Rerouted around the ${kindNoun(h.kind)} · ${formatDistance(detour.distance)} to ${route.to.name}`,
				justReported ? 8000 : 3000,
				justReported ? { label: 'Undo report', onclick: () => undoReported(h) } : null
			);
		} catch (e) {
			console.error('Bypass failed:', e);
			toast.show(routingError(e, 'Could not find a way around — try again'));
		} finally {
			bypassing = false;
		}
	}

	/** Back out of a parking reroute to the plain destination route. */
	function backToDestination() {
		if (!destination) return;
		mapView.selectedParking = null; // the $effect resets lastRoutedParking
		planTo(destination);
	}

	/** Show bike parking near the rider right now, with no route planned yet. */
	async function parkingNearMe() {
		const here = location.best;
		try {
			mapView.parking = await fetchBikeParking(here);
			mapView.selectedParking = null;
			toast.show('Showing bike parking near you — tap one to route there');
		} catch (e) {
			console.error('Nearby parking lookup failed:', e);
			toast.show('Could not load nearby bike parking');
		}
	}

	function reset() {
		destination = null;
		choosing = false;
		query = '';
		mapView.clear();
	}

	// A saved route: /map/navigate?route=<id> ("Open route in map"),
	// plus &start=1 to go straight into turn-by-turn (Follow Route → Start).
	onMount(async () => {
		const id = page.url.searchParams.get('route');
		if (!id) return;
		planning = true;
		try {
			const saved = toMapRoute(await getRoute(id));
			destination = saved.to;
			mapView.setRoute(saved, true);
			if (page.url.searchParams.get('start') === '1') startNavigation();
			await loadParking(saved.to);
		} catch (e) {
			console.error('Saved route failed to load:', e);
			toast.show('Could not open that route');
		} finally {
			planning = false;
		}
	});

	// Leaving the Navigate screen clears the map overlays it added.
	onDestroy(() => {
		if (navSettings.simulate && mapView.navigating) location.stop();
		mapView.clear();
	});
</script>

{#if obstruction}
	<!-- the card takes the type's colour and badge, the same as its pin on the map -->
	<div
		class="hazard-ask obstruction"
		role="alertdialog"
		aria-labelledby="obstruction-title"
		style="--pin: {kindInfo(obstruction.kind).color}"
	>
		<p id="obstruction-title">
			<HazardBadge kind={obstruction.kind} />
			<span>
				{#if ownReport}
					{kindLabel(obstruction.kind)} reported — reroute around it?
				{:else}
					Reroute around the {kindNoun(obstruction.kind)}, or keep going?
				{/if}
			</span>
		</p>
		<!-- short on purpose: the description and photo were on the "still there?" card
		     a moment ago (or it's your own report) -->
		<p class="ask-desc">
			{confirmed ? 'Thanks for confirming.' : 'Thanks — other riders will see this.'}
		</p>
		<div class="ask-buttons">
			<button type="button" class="primary" disabled={bypassing} onclick={bypass}>
				{bypassing ? 'Finding a way around…' : 'Reroute'}
			</button>
			<button type="button" disabled={bypassing} onclick={ignoreObstruction}>Keep going</button>
		</div>
	</div>
{:else if asking}
	<div class="hazard-ask" role="alertdialog" aria-labelledby="ask-title">
		<p id="ask-title" class="ask-title">
			<HazardBadge kind={asking.kind} />
			<span>
				{#if askingAhead != null}
					{kindLabel(asking.kind)}
					{askingAhead < 30 ? 'just ahead' : `${formatDistance(askingAhead)} ahead`} — is it still there?
				{:else}
					Is the {kindNoun(asking.kind)} still there?
				{/if}
			</span>
		</p>
		{#if asking.description}<p class="ask-desc">{asking.description}</p>{/if}
		{#if asking.photo_url}
			<div class="ask-photo">
				<HazardPhoto url={asking.photo_url} label={kindLabel(asking.kind)} />
			</div>
		{/if}
		<div class="ask-buttons">
			<button type="button" onclick={() => answer(true)}>Yes</button>
			<button type="button" onclick={() => answer(false)}>No</button>
		</div>
	</div>
{:else if thanked}
	<div class="hazard-ask" role="status"><p>Thank you for reporting</p></div>
{/if}

<Panel>
	{#if mapView.navigating && mapView.route}
		<!-- ── Navigating: turn-by-turn directions ─────────────────────── -->
		{#if arrived}
			<div class="arrived" role="status">
				<Flag size={28} />
				<div class="turn-text">
					<span class="instruction">You've arrived at {mapView.route.to.name}</span>
					{#if ride.recording}
						<span class="turn-dist"
							>{ride.paused ? 'Recording paused' : 'Recording'} · {ride.clock} · {(
								ride.metres / 1000
							).toFixed(1)} km</span
						>
					{/if}
				</div>
			</div>
			<div class="arrived-actions">
				{#if ride.recording}
					<Button block onclick={finishRide}><Square size={16} /> Finish &amp; save ride</Button>
					<Button block variant="secondary" onclick={endNavigation}>Done, keep recording</Button>
				{:else}
					<Button block onclick={endNavigation}>Done</Button>
				{/if}
			</div>
		{:else}
			<div class="nav-head">
				{#if currentStep}
					{@const Icon = maneuverIcon(currentStep.maneuver)}
					<div class="turn-icon"><Icon size={28} /></div>
					<div class="turn-text">
						<span class="instruction">{currentStep.instruction}</span>
						<span class="turn-dist">{formatDistance(currentStep.distance)}</span>
					</div>
				{/if}
				<button class="end" type="button" aria-label="End navigation" onclick={endNavigation}>
					<Square size={16} /> End
				</button>
			</div>
			{#if ride.recording}
				<!-- the ride being recorded (Record route setting, or started on Ride & Record):
				     pause it for a break without leaving the directions -->
				<div class="rec-row" class:paused={ride.paused}>
					<span class="rec-status" role="status">
						{#if ride.paused}
							<Pause size={12} fill="currentColor" />
						{:else}
							<Circle size={10} fill="currentColor" class="rec-dot" />
						{/if}
						{ride.paused ? 'Paused' : 'Recording'} · {ride.clock} ·
						{(ride.metres / 1000).toFixed(1)} km
					</span>
					<button
						type="button"
						class="rec-toggle"
						onclick={() => (ride.paused ? ride.resume() : ride.pause())}
					>
						{#if ride.paused}
							<Play size={14} fill="currentColor" /> Resume
						{:else}
							<Pause size={14} fill="currentColor" /> Pause
						{/if}
					</button>
				</div>
			{/if}
		{/if}

		<p class="summary">
			<strong>{formatDistance(mapView.route.distance)}</strong>
			· {formatDuration(mapView.route.duration)}
			{#if pathsLabel(mapView.route)}
				<span class="src"><TreePine size={13} /> {pathsLabel(mapView.route)}</span>
			{/if}
		</p>

		<h3>Directions</h3>
		<ol class="steps">
			{#each mapView.route.steps as step, i (i)}
				{@const Icon = maneuverIcon(step.maneuver)}
				<li class="step" class:done={i < currentStepIndex} class:current={i === currentStepIndex}>
					<Icon size={18} />
					<span class="step-text">{step.instruction}</span>
					{#if step.distance > 0}
						<span class="step-dist">{formatDistance(step.distance)}</span>
					{/if}
				</li>
			{/each}
		</ol>
	{:else if showSettings}
		<!-- ── Navigation Settings ─────────────────────────────────────── -->
		<div class="sheet-head">
			<h2>Navigation Settings</h2>
			<button
				class="clear"
				type="button"
				aria-label="Close settings"
				onclick={() => (showSettings = false)}
			>
				<X size={22} />
			</button>
		</div>
		<label class="setting">
			<span>Show nearby bicycle parking at destination</span>
			<input
				type="checkbox"
				role="switch"
				checked={navSettings.showParking}
				onchange={(e) => setShowParking(e.currentTarget.checked)}
			/>
		</label>
		<label class="setting">
			<span>
				Prefer park connectors, avoid roads
				<small>Puts routes with the most riding on PCN and paths first</small>
			</span>
			<input
				type="checkbox"
				role="switch"
				checked={navSettings.avoidRoads}
				onchange={(e) => setAvoidRoads(e.currentTarget.checked)}
			/>
		</label>
		<label class="setting">
			<span>
				Record route
				<small>Start recording the ride automatically when navigation starts</small>
			</span>
			<input
				type="checkbox"
				role="switch"
				checked={navSettings.autoRecord}
				onchange={(e) => {
					navSettings.autoRecord = e.currentTarget.checked;
					navSettings.save();
				}}
			/>
		</label>
		<Button block variant="secondary" onclick={() => (showSettings = false)}>Done</Button>
	{:else if choosing && destination}
		<!-- ── Route Selection: pick one of the offered routes ─────────── -->
		<div class="sheet-head">
			<button class="clear" type="button" aria-label="Back" onclick={reset}>
				<ChevronLeft size={26} />
			</button>
			<h2>Route Selection</h2>
			<button
				class="clear"
				type="button"
				aria-label="Navigation settings"
				onclick={() => (showSettings = true)}
			>
				<Settings size={22} />
			</button>
		</div>
		<ul class="choices">
			{#each mapView.alternatives as r, i (r)}
				{@const along = hazardsAlong(r)}
				<li>
					<button
						type="button"
						class="choice"
						class:selected={i === mapView.alternativeIndex}
						aria-pressed={i === mapView.alternativeIndex}
						onclick={() => mapView.chooseAlternative(i)}
					>
						<span class="choice-name">
							Route {i + 1}
							{#if r === bestForPcn}
								<span class="pcn-tag"><TreePine size={12} /> Best for PCN</span>
							{/if}
						</span>
						<span class="choice-meta">
							<span><Bike size={15} /> {formatDuration(r.duration)}</span>
							<span><MapPin size={15} /> {formatDistance(r.distance)}</span>
						</span>
						{#if r.roadShare != null}
							<span class="choice-roads">
								{pathsLabel(r)} · {Math.round(r.roadShare * 100)}% on roads
							</span>
						{:else if r.source === 'onemap'}
							<span class="choice-roads">OneMap cycling route (uses park connectors)</span>
						{/if}
						{#if along.length}
							<span class="choice-hazards">
								<TriangleAlert size={13} />
								{hazardText(r)} on the way
							</span>
							<!-- what each one is, in the reporter's words: "Hazard" alone is too vague -->
							{#each along.slice(0, CHOICE_HAZARDS_MAX) as { h } (h.id)}
								<span class="choice-hazard">
									<HazardBadge kind={h.kind} size={18} />
									<span class="choice-hazard-text">
										<strong>{kindLabel(h.kind)}</strong>{#if h.description.trim()}
											· {h.description}{/if}
									</span>
								</span>
							{/each}
							{#if along.length > CHOICE_HAZARDS_MAX}
								<span class="choice-hazard more">+{along.length - CHOICE_HAZARDS_MAX} more</span>
							{/if}
						{:else if mapView.alternatives.some((o) => blockingCount(o) > 0)}
							<span class="choice-hazards avoids">
								<OctagonAlert size={13} /> Avoids reported hazards
							</span>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
		<Button block onclick={confirmRoute}>Confirm</Button>
	{:else if destination}
		<!-- ── Planned route: summary, start, parking ──────────────────── -->
		<div class="plan-head">
			<div>
				<span class="to-label">Route to</span>
				<h2>{destination.name}</h2>
			</div>
			<button class="clear" type="button" aria-label="Clear route" onclick={reset}>
				<X size={22} />
			</button>
		</div>

		{#if mapView.route}
			<p class="summary">
				<strong>{formatDistance(mapView.route.distance)}</strong>
				· {formatDuration(mapView.route.duration)}
				<span class="src"
					>{mapView.route.source === 'onemap' ? 'OneMap' : mapView.route.source}</span
				>
				{#if pathsLabel(mapView.route)}
					<span class="src"><TreePine size={13} /> {pathsLabel(mapView.route)}</span>
				{/if}
			</p>
			{#if hazardCount(mapView.route)}
				<div class="hazard-warning" role="status">
					<TriangleAlert size={18} />
					<span>
						This route passes {hazardText(mapView.route)}, marked in red.
					</span>
					{#if blockingCount(mapView.route) && destination}
						<button
							type="button"
							class="avoid"
							disabled={planning}
							onclick={() => planTo(destination!, true)}
						>
							Avoid them
						</button>
					{/if}
				</div>
				<!-- each report on the route, in the order you'd meet it: tap for the photo -->
				<ul class="route-hazards" aria-label="Reports on this route">
					{#each hazardsAlong(mapView.route) as { h, at } (h.id)}
						<li>
							<button type="button" onclick={() => (hazards.viewing = h)}>
								<HazardBadge kind={h.kind} size={32} />
								<span class="rh-text">
									<span class="rh-head">
										<strong>{kindLabel(h.kind)}</strong>
										<small>{at < 50 ? 'at the start' : `after ${formatDistance(at)}`}</small>
									</span>
									<span class="rh-desc" class:none={!h.description.trim()}>
										{h.description.trim() ||
											(h.photo_url ? 'No description — tap to see the photo' : 'No description')}
									</span>
								</span>
								<ChevronRight size={18} />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="start">
				<Button block disabled={planning} onclick={startNavigation}>
					<Play size={18} /> Start navigation
				</Button>
			</div>
		{:else if planning}
			<p class="summary muted">Planning your ride…</p>
		{/if}

		<h3>
			<ParkingSquare size={18} /> Bike parking near {destination.name}
			{#if mapView.selectedParking != null}
				<button class="back-parking" type="button" onclick={backToDestination}>
					<ChevronLeft size={16} /> Back to route
				</button>
			{/if}
		</h3>
		<ul class="parking">
			{#each mapView.parking as spot, i (spot.description + i)}
				<li>
					<button
						type="button"
						class="spot"
						class:selected={i === mapView.selectedParking}
						onclick={() => (mapView.selectedParking = i)}
					>
						<Bike size={18} />
						<span class="text">
							<span class="name">{spot.description}</span>
							<span class="meta">
								{spot.rackCount} racks · {spot.sheltered ? 'Sheltered' : 'Open'}
							</span>
						</span>
					</button>
				</li>
			{:else}
				<li class="empty">
					{planning ? 'Looking for bike parking…' : 'No bike parking found nearby'}
				</li>
			{/each}
		</ul>
	{:else}
		<!-- ── Idle: search + recent + parking near me ─────────────────── -->
		<SearchBar
			placeholder="Where to?"
			bind:value={query}
			onback={() => goto(resolve('/map'))}
			onsubmit={onSubmit}
			onsettings={() => (showSettings = true)}
		/>

		<div class="chips">
			<Chip label="Saved" icon={Bookmark} onclick={() => goto(resolve('/profile/saved'))} />
			<Chip label="Parking near me" icon={ParkingSquare} onclick={parkingNearMe} />
			<Chip label={showPopular ? 'Recent' : 'Popular Spots'} icon={Flame} onclick={togglePopular} />
		</div>

		{#if query.trim().length >= 2}
			<h3>Places</h3>
			<ul class="list">
				{#each results as p (p.name)}
					<RecentItem title={p.name} onclick={() => planTo(p)} />
				{:else}
					<li class="empty">Searching…</li>
				{/each}
			</ul>
		{/if}

		{#if showPopular}
			<h3>Popular spots</h3>
			<ul class="list">
				{#if popular === null}
					<li class="empty">Loading…</li>
				{:else}
					{#each popular as p (p.name)}
						<RecentItem
							title={p.name}
							detail="{formatDistance(p.away)} away{p.riders
								? ` · ${p.riders} riders went here`
								: ''}"
							onclick={() => planTo({ name: p.name, coord: p.coord })}
						/>
					{/each}
				{/if}
			</ul>
		{:else}
			<h3>Recent</h3>
			<ul class="list">
				{#if recents === null}
					<li class="empty">Loading…</li>
				{:else}
					{#each recent as p (p.name)}
						<RecentItem
							title={p.name}
							minutes={p.duration_s != null ? Math.round(p.duration_s / 60) : undefined}
							km={p.distance_m != null ? Math.round(p.distance_m / 100) / 10 : undefined}
							onclick={() => planTo({ name: p.name, coord: p.coord })}
						/>
					{:else}
						<li class="empty">
							{query.trim()
								? `No recent places match “${query.trim()}”`
								: auth.user
									? 'Places you navigate to will show up here.'
									: 'Log in to keep your recent places.'}
						</li>
					{/each}
				{/if}
			</ul>
		{/if}
	{/if}
</Panel>

<style>
	.chips {
		display: flex;
		gap: var(--sp-2);
		margin: var(--sp-3) 0;
		overflow-x: auto;
		scrollbar-width: none; /* Firefox */
		-ms-overflow-style: none; /* legacy Edge/IE */
	}
	.chips::-webkit-scrollbar {
		display: none; /* Chrome/Safari */
	}
	h3 {
		display: flex;
		align-items: center;
		gap: var(--sp-1);
		margin: var(--sp-3) 0 0;
		padding-bottom: var(--sp-2);
		border-bottom: 1.5px solid var(--border-strong);
		font-size: var(--fs-md);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.empty {
		padding: var(--sp-3) 0;
		color: var(--text-muted);
	}

	/* ── "Is the hazard still there?" card over the map ─────────────── */
	.hazard-ask {
		position: absolute;
		top: var(--sp-3);
		left: var(--sp-3);
		right: var(--sp-3);
		z-index: 25;
		padding: var(--sp-3) var(--sp-4);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow);
		text-align: center;
	}
	.hazard-ask p {
		margin: 0;
		font-weight: 800;
	}
	.hazard-ask .ask-desc {
		margin-top: var(--sp-1);
		font-weight: 400;
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.ask-photo {
		margin-top: var(--sp-2);
	}
	.ask-buttons {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--sp-3);
		margin-top: var(--sp-3);
	}
	.ask-buttons button {
		min-height: 44px;
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		font-weight: 700;
		cursor: pointer;
	}
	.ask-buttons button.primary {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
	}
	.ask-buttons button:disabled {
		opacity: 0.6;
	}
	/* "Closure ahead" — same card, with a thick edge in the type's colour (the
	   colour of its pin) so it reads as a warning about that kind of report */
	.hazard-ask.obstruction {
		border: 2.5px solid var(--pin, var(--danger));
	}
	.hazard-ask.obstruction #obstruction-title,
	.hazard-ask .ask-title {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		text-align: left;
	}
	.ask-buttons button:active {
		background: var(--border-strong);
		color: var(--surface);
	}

	/* ── Settings + Route Selection ─────────────────────────────────── */
	.sheet-head {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin-bottom: var(--sp-2);
	}
	.sheet-head h2 {
		flex: 1;
	}
	.setting {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3);
		min-height: var(--tap);
		padding: var(--sp-2) 0;
		border-bottom: 1px solid var(--border);
		font-weight: 600;
	}
	.setting small {
		display: block;
		font-weight: 400;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.setting:last-of-type {
		margin-bottom: var(--sp-4);
	}
	/* checkbox drawn as an on/off switch, like the sketch */
	.setting input {
		flex: none;
		appearance: none;
		width: 52px;
		height: 30px;
		margin: 0;
		border: 2px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		position: relative;
		cursor: pointer;
		transition: background 0.15s;
	}
	.setting input::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--border-strong);
		transition: transform 0.15s;
	}
	.setting input:checked {
		background: var(--accent);
		border-color: var(--accent);
	}
	.setting input:checked::after {
		background: var(--surface);
		transform: translateX(22px);
	}
	.setting input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.choices {
		list-style: none;
		margin: 0 0 var(--sp-3);
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
	}
	.choice {
		width: 100%;
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: 2px var(--sp-3);
		padding: var(--sp-2) var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		text-align: left;
		cursor: pointer;
	}
	.choice.selected {
		background: var(--border-strong);
		color: var(--surface);
	}
	.choice-name {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		font-size: var(--fs-lg);
		font-weight: 800;
	}
	.pcn-tag {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--fs-xs);
		font-weight: 800;
	}
	.choice-meta {
		display: flex;
		gap: var(--sp-3);
		font-size: var(--fs-sm);
		font-weight: 700;
	}
	.choice-meta span {
		display: flex;
		align-items: center;
		gap: var(--sp-1);
	}
	.choice-hazards {
		grid-column: 1 / -1;
		width: 100%;
		display: flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
		white-space: normal;
		font-size: var(--fs-xs);
		font-weight: 700;
		line-height: 1.3;
		color: var(--danger);
	}
	.choice-hazards :global(svg) {
		flex: none;
	}
	.choice-hazards.avoids {
		color: var(--accent);
	}
	/* one line per report under the count: type badge, type, the reporter's words */
	.choice-hazard {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		font-size: var(--fs-xs);
		line-height: 1.3;
	}
	.choice-hazard-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.choice-hazard.more {
		padding-left: 24px;
		opacity: 0.8;
	}
	/* ── Reports on the planned route: tap one for its photo ───────── */
	.route-hazards {
		list-style: none;
		margin: calc(-1 * var(--sp-1)) 0 var(--sp-3);
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
	}
	.route-hazards button {
		width: 100%;
		min-height: var(--tap);
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		padding: var(--sp-2) var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--text);
		text-align: left;
		cursor: pointer;
	}
	.route-hazards button:active {
		background: var(--surface-2);
	}
	.rh-text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.rh-head {
		display: flex;
		align-items: baseline;
		gap: var(--sp-2);
	}
	.rh-head small {
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
	/* the reporter's words, up to two lines */
	.rh-desc {
		font-size: var(--fs-sm);
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.rh-desc.none {
		color: var(--text-muted);
	}
	/* "Avoid them" inside the hazard warning */
	.hazard-warning span {
		flex: 1;
	}
	.hazard-warning .avoid {
		flex: none;
		min-height: 32px;
		padding: 0 var(--sp-3);
		border: none;
		border-radius: 999px;
		background: var(--danger);
		color: #fff;
		font-size: var(--fs-xs);
		font-weight: 800;
		cursor: pointer;
	}
	.hazard-warning .avoid:disabled {
		opacity: 0.6;
	}
	/* the selected (dark) row needs a lighter red to stay readable */
	.choice.selected .choice-hazards {
		color: #ff9b96;
	}
	.hazard-warning {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin: 0 0 var(--sp-3);
		padding: var(--sp-2) var(--sp-3);
		border: 1.5px solid var(--danger);
		border-radius: var(--radius-sm);
		background: #fdecec;
		color: #a3201b;
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.choice-roads {
		grid-column: 1 / -1;
		font-size: var(--fs-xs);
		opacity: 0.8;
	}

	/* ── Planned route view ─────────────────────────────────────────── */
	.plan-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		margin-top: var(--sp-1);
	}
	.to-label {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	h2 {
		margin: 0;
		font-size: var(--fs-lg);
		font-weight: 800;
	}
	.clear {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		border: none;
		background: none;
		cursor: pointer;
	}
	.summary {
		margin: var(--sp-1) 0 var(--sp-2);
		font-size: var(--fs-md);
	}
	.summary.muted {
		color: var(--text-muted);
	}
	.summary .src {
		display: inline-block;
		margin-left: var(--sp-1);
		padding: 2px var(--sp-2);
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--fs-xs);
		font-weight: 700;
		text-transform: capitalize;
	}
	.parking {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.spot {
		width: 100%;
		min-height: var(--tap);
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-2) 0;
		border: none;
		border-bottom: 1.5px solid var(--border);
		background: none;
		text-align: left;
		cursor: pointer;
	}
	.spot.selected .name {
		color: var(--accent);
	}
	.spot .text {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.name {
		font-weight: 700;
	}
	.meta {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}

	/* ── Start button ───────────────────────────────────────────────── */
	.start {
		margin: var(--sp-2) 0 var(--sp-3);
	}

	/* ── Parking section back button ────────────────────────────────── */
	h3 .back-parking {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 2px var(--sp-2);
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		font-size: var(--fs-xs);
		font-weight: 700;
		cursor: pointer;
	}

	/* ── Navigating: directions ─────────────────────────────────────── */
	.nav-head {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		margin-top: var(--sp-1);
	}
	/* ── Arrived ──────────────────────────────────────────────────── */
	.arrived {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		margin-top: var(--sp-1);
		padding: var(--sp-3);
		border-radius: var(--radius);
		background: var(--accent-soft);
		color: var(--accent);
	}
	.arrived .instruction {
		color: var(--text);
	}
	.arrived-actions {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin: var(--sp-3) 0;
	}
	.turn-icon {
		flex: none;
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: var(--accent-soft);
		color: var(--accent);
	}
	.turn-text {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}
	.turn-text .instruction {
		font-weight: 800;
		font-size: var(--fs-md);
	}
	.turn-dist {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.end {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		padding: var(--sp-1) var(--sp-3);
		border: none;
		border-radius: 999px;
		background: var(--danger);
		color: #fff;
		font-weight: 700;
		font-size: var(--fs-sm);
		cursor: pointer;
	}
	/* ── Recording while navigating: status + Pause / Resume ──────── */
	.rec-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-2);
		margin-top: var(--sp-3);
		padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius);
	}
	.rec-status {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
		font-size: var(--fs-sm);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.rec-status :global(.rec-dot) {
		flex: none;
		color: var(--danger);
	}
	.rec-row.paused .rec-status {
		color: var(--text-muted);
	}
	.rec-toggle {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--sp-1);
		min-height: 40px;
		padding: 0 var(--sp-3);
		border: 1.5px solid var(--border-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		font-weight: 700;
		font-size: var(--fs-sm);
		cursor: pointer;
	}
	.rec-row.paused .rec-toggle {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
	}
	.steps {
		list-style: none;
		margin: var(--sp-2) 0 0;
		padding: 0;
	}
	.step {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-2) 0;
		border-bottom: 1.5px solid var(--border);
		color: var(--text);
	}
	.step-text {
		flex: 1;
		min-width: 0;
	}
	.step-dist {
		flex: none;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.step.done {
		color: var(--text-muted);
		opacity: 0.55;
	}
	.step.current {
		font-weight: 800;
		color: var(--accent);
	}
</style>
