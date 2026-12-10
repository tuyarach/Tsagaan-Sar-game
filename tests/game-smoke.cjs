const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
for (let frame = 1; frame <= 4; frame++) {
  assert.equal(
    fs.existsSync(path.join(root, `assets/characters/player/walk/front/wife-walk-front-${String(frame).padStart(2, "0")}.png`)),
    true,
    "All four supplied front-walk PNGs must remain source assets",
  );
}

class Element {
  constructor(tag = "div") {
    this.tag = tag;
    this.children = [];
    this.style = {};
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.classList = { add() {}, remove() {}, toggle() {} };
  }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  click() { this.listeners.click?.(); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  querySelectorAll() { return this.buttons || []; }
  querySelector(selector) { return selector === "#patience-fill" || selector.startsWith("#refill-fill-") ? this.fill : this.selectors?.[selector] || null; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  remove() { this.removed = true; }
  focus() {}
}

const ids = `game-canvas apartment-preview skyline-layer toast phase-line time-line day-progress
  task-list guest-request-layer carry-mode
  carry-list interaction ending-panel primary pause sound-toggle`.trim().split(/\s+/);
const elements = Object.fromEntries(ids.map((id) => [id, new Element(id)]));

let onLoad;
let onUpdate;
let delta = 0.05;
const windowEvents = {};
const actors = [];
const loadedSprites = {};
const spriteOptions = {};
const context = vm.createContext({
  window: {
    addEventListener(type, listener) { windowEvents[type] = listener; },
  },
  document: {
    getElementById(id) { return elements[id]; },
    createElement(tag) { return new Element(tag); },
    importNode(node) { return node; },
  },
  DOMParser: class {
    parseFromString() {
      const svg = new Element("svg");
      svg.fill = new Element("rect");
      svg.selectors = Object.fromEntries(["sky-day", "sky-dusk", "sky-night"].map(id => ["#" + id, new Element("g")]));
      return { documentElement: svg };
    }
  },
  kaboom() {},
  loadSprite(name, uri, options) {
    assert.match(uri, /^data:image\/(?:png|svg\+xml);base64,/);
    loadedSprites[name] = uri;
    spriteOptions[name] = options;
  },
  sprite(name, options) { return { kind: "sprite", name, options }; },
  pos(x, y) { return { kind: "pos", x, y }; },
  anchor() { return {}; },
  scale(value) { return { kind: "scale", value }; },
  z(value) { return { kind: "z", value }; },
  add(parts) {
    const actor = {
      name: parts.find((part) => part.kind === "sprite")?.name,
      pos: parts.find((part) => part.kind === "pos"),
      depth: parts.find((part) => part.kind === "z")?.value,
      z: parts.find((part) => part.kind === "z")?.value,
      size: parts.find((part) => part.kind === "scale")?.value,
      width: parts.find((part) => part.kind === "sprite")?.options?.width,
      height: parts.find((part) => part.kind === "sprite")?.options?.height,
      frame: 0,
      animSpeed: 1,
      play(name) { this.playing = name; this.frame = 0; },
    };
    actors.push(actor);
    return actor;
  },
  destroy(actor) { actor.destroyed = true; },
  onLoad(listener) { onLoad = listener; },
  onUpdate(listener) { onUpdate = listener; },
  dt() { return delta; },
  Math, Set, Map, Object, Number, String, DOMException,
});

for (const file of [
  "assets/backgrounds/tsagaan-sar-apartment-data.js",
  "assets/backgrounds/tsagaan-sar-sprites-data.js",
  "audio.js",
  "main.js",
]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context);
}

const run = (code) => vm.runInContext(code, context);
const finishGreeting = () => {
  for (let tick = 0; tick < 400 && run("state.phase") === "greeting"; tick++) onUpdate();
  assert.notEqual(run("state.phase"), "greeting");
};
onLoad();
assert.ok(actors.some((actor) => actor.name === "body-front-idle-0"));
assert.equal(actors.some((actor) => actor.name === "marker-tea"), false);
assert.equal(actors.filter((actor) => actor.name?.startsWith("chair-")).length, 7);
assert.ok(actors.some((actor) => actor.name === "dining-table"));
assert.equal(actors.find((actor) => actor.name === "dining-table").width, 228);
assert.equal(run("DINING_FURNITURE[0].name"), "chair-front");
assert.equal(run("DINING_FURNITURE[1].name"), "chair-front");
assert.equal(run("DINING_FURNITURE[4].name"), "chair-back");
assert.equal(run("DINING_FURNITURE[6].name"), "chair-back");
assert.equal(run("DINING_FURNITURE[0].y + DINING_FURNITURE[0].height"), 249);
assert.equal(run("DINING_FURNITURE[4].y + DINING_FURNITURE[4].height"), 331);
for (const name of ["dining-table", "chair-back", "chair-front", "chair-left", "chair-right"]) {
  assert.ok(loadedSprites[name].startsWith("data:image/png;base64,"));
}
assert.ok(loadedSprites["body-front-idle-0"].startsWith("data:image/svg+xml;base64,"));
assert.ok(loadedSprites["body-front-tired-0"].startsWith("data:image/svg+xml;base64,"));
for (let guest = 1; guest <= 4; guest++) {
  for (const facing of ["front", "back"]) {
    const svg = loadedSprites[`guest${guest}-seated-${facing}`];
    assert.ok(svg.startsWith("data:image/svg+xml;base64,"));
    const content = Buffer.from(svg.split(",")[1], "base64").toString();
    assert.match(content, new RegExp(`seated facing ${facing === "front" ? "front" : "away"}`));
  }
}
assert.ok(loadedSprites["item-tea"].startsWith("data:image/svg+xml;base64,"));
assert.ok(loadedSprites["arm-front-0"].startsWith("data:image/svg+xml;base64,"));
for (const direction of ["front", "back", "right", "left"]) {
  for (let mask = 0; mask < 4; mask++) {
    const name = `body-${direction}-walk-${mask}`;
    assert.ok(loadedSprites[name].startsWith("data:image/png;base64,"));
    assert.equal(spriteOptions[name].sliceX, 4);
    assert.equal(spriteOptions[name].anims.walk.from, 0);
    assert.equal(spriteOptions[name].anims.walk.to, 3);
    assert.equal(spriteOptions[name].anims.walk.speed, 6.25);
    assert.equal(spriteOptions[name].anims.walk.loop, true);
    const png = Buffer.from(loadedSprites[name].split(",")[1], "base64");
    assert.equal(png.readUInt32BE(16), 120);
    assert.equal(png.readUInt32BE(20), 56);
  }
}
assert.notEqual(loadedSprites["request-tea"], loadedSprites["request-buuz"]);
for (const name of ["marker-greet", "marker-dish", "marker-cloth", "marker-wash"]) {
  assert.ok(loadedSprites[name].startsWith("data:image/svg+xml;base64,"));
}
for (const name of ["request-greet", "request-dish", "request-cloth", "request-wash"]) {
  assert.ok(run(`window.TSAGAAN_SAR_UI_SVGS["${name}"]`).startsWith("data:image/svg+xml;base64,"));
}
assert.equal(run('requestUiIcon({ type: "greet", stage: "request" })'), "request-greet");
assert.equal(run('requestUiIcon({ type: "clear", stage: "request" })'), "request-dish");
assert.equal(run('requestUiIcon({ type: "clear", stage: "sink" })'), "request-wash");
assert.equal(run('requestMarkerSprite({ type: "greet", stage: "request" })'), "marker-greet");
assert.equal(run('requestMarkerSprite({ type: "clear", stage: "sink" })'), "marker-wash");
assert.equal(actors.find((actor) => actor.name === "body-front-idle-0").size, 2.025);
assert.ok(Math.abs(actors.find((actor) => actor.name === "body-front-idle-0").pos.y - 306.7) < 0.001);
assert.equal(actors.find((actor) => actor.name === "husband").size, 2.025);
assert.equal(actors.some((actor) => actor.name === "child"), false);
assert.equal(loadedSprites.child, undefined);
assert.ok(loadedSprites.husband.startsWith("data:image/svg+xml;base64,"));
const husbandSvg = Buffer.from(loadedSprites.husband.split(",")[1], "base64").toString();
assert.match(husbandSvg, /id="near-leg"/);
assert.match(husbandSvg, /translate\(48 0\) scale\(-1 1\)/);
assert.ok(run("husbandActor.z > furnitureActors[7].z"), "Husband must draw above his chair");
assert.ok(run("husbandActor.z < furnitureActors[3].z"), "Table must draw above the seated husband");
assert.ok(run("[0, 1, 2].every(index => planVisit(index).every(plan => plan.target !== 'child' && plan.type !== 'spill'))"));
// Only furniture leg footprints block the player's feet.
for (const [x, y] of [[322, 242], [441, 207], [380, 326]]) {
  assert.equal(run(`walkable(${x}, ${y})`), true, `Expected a walkable route behind a chair at ${x},${y}`);
}
for (const [x, y] of [[441, 209], [380, 223], [350, 242], [580, 242]]) {
  assert.equal(run(`walkable(${x}, ${y})`), true, `Expected space above the chair legs at ${x},${y} to be walkable`);
}
for (const [x, y] of [[441, 228], [526, 228], [344, 275], [381, 310], [456, 310], [531, 310], [589, 275]]) {
  assert.equal(run(`walkable(${x}, ${y})`), false, `Expected the chair-leg footprint at ${x},${y} to be blocked`);
}
for (const [x, y] of [[344, 250], [589, 250], [381, 326], [456, 326], [531, 326], [344, 310], [589, 310]]) {
  assert.equal(run(`walkable(${x}, ${y})`), true, `Expected clear floor outside the chair legs at ${x},${y} to be walkable`);
}
for (const [x, y] of [[390, 220], [470, 220], [550, 220], [350, 250], [580, 250], [415, 310]]) {
  assert.equal(run(`walkable(${x}, ${y})`), true, `Expected floor outside the table legs at ${x},${y} to be walkable`);
}
for (const [x, y] of [[390, 250], [470, 270], [550, 280], [381, 290], [456, 290], [531, 290]]) {
  assert.equal(run(`walkable(${x}, ${y})`), false, `Expected the table-leg footprint at ${x},${y} to be blocked`);
}
const reachable = run(`(() => {
  const queue = [[310, 319]];
  const seen = new Set(["310,319"]);
  const step = 4;
  for (let index = 0; index < queue.length; index++) {
    const [x, y] = queue[index];
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx, ny = y + dy, key = nx + "," + ny;
      if (seen.has(key) || !walkable(nx, ny)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  const nearAny = (point, radius) => queue.some(([x, y]) =>
    Math.hypot(x - point.x, y - point.y) <= radius);
  return {
    tea: nearAny(STATIONS.tea, 35), buuz: nearAny(STATIONS.buuz, 28),
    sink: nearAny(STATIONS.sink, 29),
    husband: nearAny(HOUSEHOLD.husband, 43),
    bedroom: [{ x: 230, y: 183 }, { x: 150, y: 100 }, { x: 90, y: 108 }].map(point => nearAny(point, 6)),
    guests: GUEST_SEATS.map((seat) => nearAny(seat, 43)),
    chairRoutes: [[322, 242], [441, 207], [380, 326]].map(([x, y]) =>
      nearAny({ x, y }, 6)),
  };
})()`);
assert.equal(reachable.tea, true);
assert.equal(reachable.buuz, true);
assert.equal(reachable.sink, true);
assert.equal(reachable.husband, true);
assert.ok(reachable.guests.every(Boolean), "Every guest must be reachable");
assert.ok(reachable.bedroom.every(Boolean), "Bedroom floor must connect to the main room through the doorway");
assert.ok(reachable.chairRoutes.every(Boolean), "Every route behind a chair must connect to the entry");
run("player.pos.x = 441; player.pos.y = 204; updateCarryPositions()");
assert.ok(run("playerActor.z < furnitureActors[0].z"), "Chair must draw over the player behind it");
run("player.pos.y = 226; updateCarryPositions()");
assert.ok(run("playerActor.z > furnitureActors[0].z"), "Player must draw over the chair in front of it");
run("player.pos.x = 380; player.pos.y = 268; updateCarryPositions()");
assert.ok(run("playerActor.z < furnitureActors[4].z"), "Front chair must cover the player behind it");
run("player.pos.x = 347; player.pos.y = 250; updateCarryPositions()");
assert.ok(run("playerActor.z < furnitureActors[2].z"), "Side chair must cover the player behind it");
run("player.pos.x = 310; player.pos.y = 319; updateCarryPositions()");

elements.primary.click();
assert.equal(run("state.phase"), "arrival"); // Start directly, with no preparation choice.
assert.equal(run("guestActors.length"), 2);
assert.deepEqual(Array.from(run("guestActors.map(actor => actor.name)")), ["guest1-idle-front", "guest2-idle-front"]);
assert.equal(run("guestRequestVisuals.size"), 1, "Arrivals have one shared seating timer");
assert.ok(run("[...guestRequestVisuals.values()].every(visual => visual.fill.attributes.width === '20')"));
assert.equal(
  elements["task-list"].children[0].children[0].src,
  run('window.TSAGAAN_SAR_UI_SVGS["request-greet"]'),
  "Arrival tasks must use the supplied invite-guests icon",
);
assert.equal(run("state.teaStock"), 0);
assert.equal(run("state.teaRefillRemaining"), 10);
for (let tick = 0; tick < 199; tick++) onUpdate();
assert.equal(run("state.teaStock"), 0);
for (let tick = 0; tick < 2; tick++) onUpdate();
assert.equal(run("state.teaStock"), 3);
assert.equal(run("teaBowlActors.length"), 3);
assert.equal(run("state.toastRemaining"), 0, "Restock completion must not create a bottom reminder");
run("player.pos.x = STATIONS.tea.x; player.pos.y = STATIONS.tea.y");
run("nearbyAction().run()");
assert.equal(run("state.teaStock"), 2);
assert.equal(run("state.teaRefillRemaining"), 10);
assert.equal(run("teaBowlActors.length"), 2);
run("nearbyAction().run()");
assert.equal(run("state.teaStock"), 1);
assert.equal(run("teaBowlActors.length"), 1);
assert.equal(run("state.inventory.filter(item => item === 'tea').length"), 2);
run("nearbyAction().run()"); // Full hands cannot remove the last bowl.
assert.equal(run("state.teaStock"), 1);
assert.equal(run("teaBowlActors.length"), 1);
elements.pause.click();
const teaBeforePause = run("state.teaRefillRemaining");
onUpdate();
assert.equal(run("state.teaRefillRemaining"), teaBeforePause);
elements.pause.click();
for (let tick = 0; tick < 199; tick++) onUpdate();
assert.equal(run("state.teaStock"), 1);
for (let tick = 0; tick < 2; tick++) onUpdate();
assert.equal(run("state.teaStock"), 3);
assert.equal(run("teaBowlActors.length"), 3);
run("player.pos.x = STATIONS.door.x; player.pos.y = STATIONS.door.y; nearbyAction().run()");
finishGreeting();
const toastBeforeGuestRequest = run("state.toastRemaining");
run('createRequest("tea", "guest0"); player.pos.x = GUEST_SEATS[0].x; player.pos.y = GUEST_SEATS[0].y; nearbyAction().run()');
assert.equal(run("state.toastRemaining"), 0, "Completing requests must not show a toast");
assert.ok(toastBeforeGuestRequest <= 0, "Seating guests must not create a bottom reminder");
assert.equal(run("state.stats.tea"), 1);
assert.equal(run("state.inventory.filter(item => item === 'tea').length"), 1);
run("resetRun()");
assert.equal(run("teaBowlActors.length"), 0);
assert.equal(run("buuzPlateActors.length"), 0);
assert.equal(run("state.inventory.length"), 0);

// The steamer has the same three-item, ten-second visible counter cycle.
elements.primary.click();
assert.equal(run("state.buuzStock"), 0);
assert.equal(run("state.buuzRefillRemaining"), 10);
assert.equal(actors.some((actor) => actor.name === "marker-buuz" && !actor.destroyed), false);
for (let tick = 0; tick < 199; tick++) onUpdate();
assert.equal(run("state.buuzStock"), 0);
for (let tick = 0; tick < 2; tick++) onUpdate();
assert.equal(run("state.buuzStock"), 3);
assert.equal(run("buuzPlateActors.length"), 3);
run("player.pos.x = STATIONS.buuz.x; player.pos.y = STATIONS.buuz.y; nearbyAction().run()");
assert.equal(run("state.buuzStock"), 2);
assert.equal(run("state.buuzRefillRemaining"), 10);
assert.equal(run("buuzPlateActors.length"), 2);
run("nearbyAction().run()");
assert.equal(run("state.buuzStock"), 1);
assert.equal(run("buuzPlateActors.length"), 1);
assert.equal(run("state.inventory.filter(item => item === 'buuz').length"), 2);
run("nearbyAction().run()"); // Both hands are full; the last plate stays.
assert.equal(run("state.buuzStock"), 1);
elements.pause.click();
const buuzBeforePause = run("state.buuzRefillRemaining");
onUpdate();
assert.equal(run("state.buuzRefillRemaining"), buuzBeforePause);
elements.pause.click();
for (let tick = 0; tick < 199; tick++) onUpdate();
assert.equal(run("state.buuzStock"), 1);
for (let tick = 0; tick < 2; tick++) onUpdate();
assert.equal(run("state.buuzStock"), 3);
assert.equal(run("buuzPlateActors.length"), 3);
run("player.pos.x = STATIONS.door.x; player.pos.y = STATIONS.door.y; nearbyAction().run()");
finishGreeting();
run('createRequest("buuz", "guest0"); player.pos.x = GUEST_SEATS[0].x; player.pos.y = GUEST_SEATS[0].y; nearbyAction().run()');
assert.equal(run("state.stats.buuz"), 1);
assert.equal(run("state.inventory.filter(item => item === 'buuz').length"), 1);
run("resetRun()");
assert.equal(run("buuzPlateActors.length"), 0);

elements.primary.click();
run("nearbyAction().run()"); // Greet at the door.
finishGreeting();
assert.equal(run("state.phase"), "service");
assert.equal(actors.find((actor) => actor.name === "guest1-seated-front").size, 2.025);

// Countdown begins when the request is created, after the guest sits.
run('createRequest("tea", "guest0")');
assert.equal(run("state.requests[0].patienceDuration"), 24);
assert.equal(run("state.requests[0].remaining"), 24);
let visual = run("guestRequestVisuals.get(state.requests[0].id)");
assert.equal(visual.fill.attributes.width, "20");
assert.equal(visual.fill.attributes.fill, "#8EAF91");
assert.ok(Math.abs(parseFloat(visual.root.style.top) - (run("GUEST_SEATS[0].y") - 73) / 384 * 100) < 0.001);

run("state.paused = true");
onUpdate();
assert.equal(run("state.requests[0].remaining"), 24);
run("state.paused = false");
onUpdate();
assert.ok(run("state.requests[0].remaining") < 24);
run("state.requests[0].remaining = 9.6; updateGuestRequestVisuals()");
assert.ok(Math.abs(Number(visual.fill.attributes.width) - 8) < 0.001);
assert.equal(visual.fill.attributes.fill, "#D6B56D");
run("state.requests[0].remaining = 4.8; updateGuestRequestVisuals()");
assert.ok(Math.abs(Number(visual.fill.attributes.width) - 4) < 0.001);
assert.equal(visual.fill.attributes.fill, "#D58A78");
assert.equal(visual.root.children.length, 2, "Guest timer contains only its request icon and bar");

// Serving removes the matching request and its attached visual immediately.
run('addItem("tea"); player.pos.x = GUEST_SEATS[0].x; player.pos.y = GUEST_SEATS[0].y; nearbyAction().run()');
assert.equal(run("state.requests.length"), 0);
assert.equal(run("guestRequestVisuals.size"), 0);
assert.equal(visual.root.removed, true);

// Expiration removes the request and counts one miss, without ending the visit.
run('createRequest("buuz", "guest0", 2)');
visual = run("guestRequestVisuals.get(state.requests[0].id)");
const missedBefore = run("state.stats.missed");
run("timedRequests(2.1)");
assert.equal(run("state.requests.length"), 0);
assert.equal(run("state.stats.missed"), missedBefore + 1);
assert.equal(visual.root.removed, true);
run("timedRequests(20)");
assert.equal(run("state.stats.missed"), missedBefore + 1);
assert.equal(run("state.phase"), "service");

// Direction changes preserve two held items and swap the proper arm/body art.
run('playerFacing = "front"; addItem("tea"); addItem("buuz"); player.pos.x = 310; player.pos.y = 319; refreshCarrySprites()');
assert.equal(run("state.inventory.length"), 2);
assert.ok(run("playerLayers.some(layer => layer.actor.name === 'body-front-idle-3')"));
for (const [key, expected] of [
  ["d", "right"], ["a", "left"], ["w", "back"], ["s", "front"],
]) {
  windowEvents.keydown({ key, repeat: false, preventDefault() {} });
  onUpdate();
  assert.equal(run("playerFacing"), expected);
  assert.ok(run(`playerLayers.some(layer => layer.actor.name === 'body-${expected}-walk-3')`));
  assert.equal(run("playerActor.playing"), "walk");
  assert.equal(run("state.inventory.length"), 2);
  windowEvents.keyup({ key });
  onUpdate();
}
run('playerFacing = "front"; playerMoving = true; refreshCarrySprites()');
const armBeforeBob = run("playerLayers.find(layer => layer.actor.name === 'arm-front-0').actor.pos.y");
run("playerActor.frame = 1; updateCarryPositions()");
assert.ok(Math.abs(run("playerLayers.find(layer => layer.actor.name === 'arm-front-0').actor.pos.y") - (armBeforeBob - 2.025)) < 0.001);
elements.pause.click();
assert.equal(run("playerActor.animSpeed"), 0);
elements.pause.click();
assert.equal(run("playerActor.animSpeed"), 1);
run('playerFacing = "right"; playerMoving = false; refreshCarrySprites()');
const depth = (name) => run(`playerLayers.find(layer => layer.actor.name === '${name}').actor.z`);
assert.ok(depth("arm-right-1") < depth("body-right-idle-3"));
assert.ok(depth("arm-right-0") > depth("body-right-idle-3"));
run('addItem("dish")');
assert.equal(run("state.inventory.length"), 2);
assert.equal(run("playerLayers.some(layer => layer.actor.name === 'tray')"), false);
assert.ok(run("playerLayers.every(layer => layer.actor.size === 2.025)"));
// The expired door greeting seats guests and counts one miss.
run("resetRun(); startWave(0); timedRequests(46)");
assert.equal(run("state.requests.length"), 0);
assert.equal(run("state.phase"), "service");
assert.equal(run("state.stats.missed"), 1);

// A fixed-duration visit ends even with an unanswered request. The steamer
// continues through the gap between groups, and pause freezes both clocks.
run('state.plans = []; createRequest("tea", "guest0"); state.buuzRefillRemaining = 1; state.visitFulfilled = VISITS[0].goal; state.waveElapsed = VISITS[0].duration - 0.02');
onUpdate();
assert.equal(run("state.phase"), "intermission");
assert.equal(run("state.stats.missed"), 2);
assert.equal(run("state.requests.length"), 0);
const intermissionBuuzBeforePause = run("state.buuzRefillRemaining");
const intervalBeforePause = run("state.intermissionRemaining");
elements.pause.click();
onUpdate();
assert.equal(run("state.buuzRefillRemaining"), intermissionBuuzBeforePause);
assert.equal(run("state.intermissionRemaining"), intervalBeforePause);
elements.primary.click();
assert.equal(run("state.phase"), "intermission");
elements.pause.click();
onUpdate();
assert.ok(run("state.buuzRefillRemaining") < intermissionBuuzBeforePause);
run("state.buuzRefillRemaining = 0.01");
onUpdate();
assert.equal(run("state.buuzStock"), 3);
assert.equal(run("buuzPlateActors.length"), 3);

// Reaching each goal allows remaining visits to finish despite some misses.
// Clearing the final goal wins and starts the automatic walk to the seat.
for (let visit = 1; visit < 3; visit++) {
  elements.primary.click();
  assert.equal(run("state.phase"), "arrival");
  run("timedRequests(46)");
  assert.equal(run("state.phase"), "service");
  assert.deepEqual(
    Array.from(run("guestActors.map(actor => actor.name)")),
    ["guest1-seated-front", "guest2-seated-front", "guest3-seated-back", "guest4-seated-back"].slice(0, visit + 2),
    "Every guest must use the seated SVG facing toward the table",
  );
  run(`state.plans = []; createRequest("tea", "guest0"); state.visitFulfilled = VISITS[${visit}].goal; state.waveElapsed = VISITS[${visit}].duration - 0.02`);
  assert.equal(run("guestRequestVisuals.size"), 1);
  onUpdate();
  assert.equal(run("guestRequestVisuals.size"), 0);
  assert.equal(run("state.phase"), visit === 2 ? "ending" : "intermission");
}
assert.equal(run("state.stats.missed"), 6);
assert.match(elements["day-progress"].textContent, /fulfilled · Missed 6/);
const choiceButtons = elements["ending-panel"].children.filter((child) => child.tag === "button");
assert.equal(choiceButtons.length, 0, "The ending must not offer clean or sit choices");
for (let tick = 0; tick < 300 && run("state.ending") !== "sit"; tick++) onUpdate();
assert.equal(run("state.ending"), "sit");
assert.equal(run("state.phase"), "ending");
assert.match(elements["ending-panel"].children[1].textContent, /Requests missed: 6/);
assert.match(elements["ending-panel"].children[1].textContent, /Help received: 0/);
elements.primary.click();
assert.equal(run("state.phase"), "intro");
assert.equal(run("guestRequestVisuals.size"), 0);
assert.equal(run("state.stats.missed"), 0);
// With no player input, the first visit ends below its goal and loses.
elements.primary.click();
for (let tick = 0; tick < 12000 && run("state.phase") !== "ending"; tick++) onUpdate();
assert.equal(run("state.phase"), "ending");
assert.equal(run("state.outcome"), "lose");
assert.equal(run("state.waveIndex"), 0);
assert.match(elements.toast.textContent, /You lose/);
assert.ok(run("state.stats.missed") > 3);
assert.equal(run("guestRequestVisuals.size"), 0);
// Arrival bars share one greeting deadline and disappear when guests sit.
run("resetRun(); startWave(2)");
assert.equal(run("guestActors.length"), 4);
assert.equal(run("guestRequestVisuals.size"), 1, "Four arrivals share the greeting deadline");
const arrivalVisuals = Array.from(run("[...guestRequestVisuals.values()]"));
const arrivalActors = Array.from(run("guestActors"));
run("state.paused = true");
onUpdate();
assert.equal(run("state.requests[0].remaining"), 45);
run("state.paused = false; timedRequests(22.5)");
assert.ok(arrivalVisuals.every(visual => visual.fill.attributes.width === "10"));
run("timedRequests(23)");
assert.equal(run("state.phase"), "service");
assert.equal(run("state.stats.missed"), 1);
assert.equal(run("guestRequestVisuals.size"), 0);
assert.ok(arrivalVisuals.every(visual => visual.root.removed));
assert.ok(arrivalActors.every(actor => actor.destroyed));
assert.equal(run("GUEST_SEATS[2].y"), 302);
assert.equal(run("GUEST_SEATS[3].y"), 302);
assert.ok(run("guestActors[2].z < furnitureActors[4].z && guestActors[3].z < furnitureActors[6].z"));

// Dirty dishes have a pickup countdown; washing has only a hovering icon.
run('state.plans = []; createRequest("clear", "guest0")');
const dirtyVisual = run("guestRequestVisuals.get(state.requests[0].id)");
assert.equal(dirtyVisual.icon.src, run("window.TSAGAAN_SAR_UI_SVGS['request-dish']"));
assert.equal(dirtyVisual.fill.attributes.width, "20");
assert.ok(Math.abs(parseFloat(dirtyVisual.root.style.left) / 100 * 688 - 441) < 0.001);
run("timedRequests(3)");
assert.equal(dirtyVisual.fill.attributes.width, "18");
run("player.pos.x = GUEST_SEATS[0].x; player.pos.y = GUEST_SEATS[0].y; nearbyAction().run()");
assert.equal(run("state.requests[0].stage"), "sink");
assert.equal(dirtyVisual.root.removed, true);
assert.equal(run("guestRequestVisuals.size"), 0, "Washing has no guest timer");
const sinkMarker = run("requestMarkers.find(actor => actor.name === 'marker-wash')");
assert.equal(sinkMarker.pos.x, 60);
assert.equal(sinkMarker.pos.y, 235);
assert.equal(elements["task-list"].children[0].children.some(child => child.className === "timer"), false);
run("timedRequests(40)");
assert.equal(run("state.requests[0].remaining"), 27, "Collected dishes must not expire while being carried to wash");
run("player.pos.x = STATIONS.sink.x; player.pos.y = STATIONS.sink.y; nearbyAction().run()");
assert.equal(run("state.requests.length"), 0);
assert.equal(dirtyVisual.root.removed, true);
assert.equal(run("state.toastRemaining"), 0);
run('showToast("Routine message"); addItem("tea"); addItem("buuz"); addItem("tea"); timedRequests(1)');
assert.equal(run("state.toastRemaining"), 0);
run("state.visitFulfilled = VISITS[state.waveIndex].goal; finishWave()");
assert.equal(run("state.phase"), "ending");
assert.ok(run("state.toastRemaining") > 0);
// Reactions use the supplied SVGs and stay attached to the requester for two seconds.
for (const emotion of ["happy", "angry"]) {
  const uri = run(`window.TSAGAAN_SAR_UI_SVGS["feedback-${emotion}"]`);
  assert.equal(
    Buffer.from(uri.split(",")[1], "base64").toString(),
    fs.readFileSync(path.join(root, "assets/ui/feedback-icons", `${emotion}.svg`), "utf8"),
  );
}
run("resetRun(); startWave(2); timedRequests(46); state.plans = []; clearFeedbackVisuals()");
run('createRequest("tea", "guest1"); addItem("tea"); player.pos.x = GUEST_SEATS[1].x; player.pos.y = GUEST_SEATS[1].y; nearbyAction().run()');
const happy = run("feedbackVisuals.get('guest1')");
assert.equal(happy.root.children[0].alt, "Request fulfilled");
assert.equal(run("feedbackVisuals.size"), 1);
assert.ok(Math.abs(parseFloat(happy.root.style.left) / 100 * 688 - 526) < 0.001);
run("state.paused = true");
for (let tick = 0; tick < 40; tick++) onUpdate();
assert.equal(happy.remaining, 2);
run("state.paused = false");
for (let tick = 0; tick < 39; tick++) onUpdate();
assert.equal(happy.root.removed, undefined);
onUpdate();
assert.equal(happy.root.removed, true);
assert.equal(run("feedbackVisuals.size"), 0);

// The husband's timer and reactions use his head, independently of guest markers.
run('createRequest("husbandTea", "husband", 1); createRequest("tea", "guest0", 30)');
const husbandRequestVisual = run("guestRequestVisuals.get(state.requests[0].id)");
const guestRequestVisual = run("guestRequestVisuals.get(state.requests[1].id)");
assert.ok(Math.abs(parseFloat(husbandRequestVisual.root.style.left) / 100 * 688 - 589) < 3);
assert.ok(Math.abs(parseFloat(husbandRequestVisual.root.style.top) / 100 * 384 - (274 - 73)) < 0.001);
assert.notEqual(husbandRequestVisual.root.style.left, guestRequestVisual.root.style.left);
run("timedRequests(1.1)");
const angryHusband = run("feedbackVisuals.get('husband')");
assert.equal(angryHusband.root.children[0].alt, "Request missed");
assert.equal(angryHusband.root.style.left, husbandRequestVisual.root.style.left);
assert.equal(angryHusband.root.style.top, husbandRequestVisual.root.style.top);
assert.equal(run("feedbackVisuals.has('guest0')"), false);
run('addItem("tea"); player.pos.x = GUEST_SEATS[0].x; player.pos.y = GUEST_SEATS[0].y; nearbyAction().run()');
for (let tick = 0; tick < 40; tick++) onUpdate();
assert.equal(angryHusband.root.removed, true);
assert.equal(run("feedbackVisuals.size"), 0);

// Picking up dishes reacts above the guest; washing must not restart the reaction.
run('createRequest("clear", "guest2"); player.pos.x = GUEST_SEATS[2].x; player.pos.y = GUEST_SEATS[2].y; nearbyAction().run()');
const pickedUp = run("feedbackVisuals.get('guest2')");
assert.equal(pickedUp.root.children[0].alt, "Request fulfilled");
assert.ok(Math.abs(parseFloat(pickedUp.root.style.left) / 100 * 688 - 381) < 0.001);
run("updateFeedbackVisuals(1); player.pos.x = STATIONS.sink.x; player.pos.y = STATIONS.sink.y; nearbyAction().run()");
assert.equal(run("feedbackVisuals.get('guest2')"), pickedUp);
assert.equal(pickedUp.remaining, 1, "Washing must not extend the pickup reaction");
run('const lateRequest = createRequest("tea", "guest3"); lateRequest.remaining = 0; completeRequest(lateRequest)');
assert.equal(run("feedbackVisuals.get('guest3').root.children[0].alt"), "Request missed");
const oldFeedback = Array.from(run("[...feedbackVisuals.values()]"));
run("resetRun()");
assert.equal(run("feedbackVisuals.size"), 0);
assert.ok(oldFeedback.every(visual => visual.root.removed));
// Goals count service requests equally; greeting, misses, and duplicate completion add nothing.
run("resetRun(); startWave(0)");
run("player.pos.x = STATIONS.door.x; player.pos.y = STATIONS.door.y; nearbyAction().run(); state.plans = []");
finishGreeting();
run("state.plans = []");
assert.equal(run("state.visitFulfilled"), 0);
run('const fast = createRequest("tea", "guest0"); completeRequest(fast); completeRequest(fast)');
assert.equal(run("state.visitFulfilled"), 1);
run('const slow = createRequest("tea", "guest1"); slow.remaining = 1; completeRequest(slow)');
assert.equal(run("state.visitFulfilled"), 2);
run('createRequest("buuz", "guest0", 1); timedRequests(2)');
assert.equal(run("state.visitFulfilled"), 2);
run("finishWave()");
assert.equal(run("state.outcome"), "lose");
assert.equal(run("state.phase"), "ending");
elements.primary.click();
assert.equal(run("state.phase"), "intro");
assert.equal(run("state.outcome"), null);
assert.equal(run("state.visitFulfilled"), 0);

// Exact targets win; each visit has enough scheduled requests to permit some misses.
for (let visit = 0; visit < 3; visit++) {
  const available = run(`planVisit(${visit}).length`);
  const goal = run(`VISITS[${visit}].goal`);
  assert.ok(available > goal);
  run(`startWave(${visit}); timedRequests(46); state.plans = []`);
  run(`for (const plan of planVisit(${visit}).slice(0, ${goal})) completeRequest(createRequest(plan.type, plan.target))`);
  assert.equal(run("state.visitFulfilled"), goal);
  assert.equal(run("state.outcome"), null, "Reaching the goal does not cut the visit short");
  run("finishWave()");
  assert.equal(run("state.phase"), visit === 2 ? "ending" : "intermission");
}
assert.equal(run("state.outcome"), "win");
assert.match(elements.toast.textContent, /You win/);
for (let tick = 0; tick < 300 && run("state.ending") !== "sit"; tick++) onUpdate();
assert.equal(run("state.ending"), "sit");
assert.equal(run("state.outcome"), "win");
assert.equal(run("state.phase"), "ending");
// Pressure starts early and increases each visit; all planned deadlines fit the visit.
for (let visit = 0; visit < 3; visit++) {
  run(`resetRun(); startWave(${visit}); timedRequests(46)`);
  assert.ok(run(`planVisit(${visit}).every(plan => plan.at + VISITS[${visit}].patience <= VISITS[${visit}].duration)`));
  run("state.waveElapsed = 1; spawnPlans()");
  assert.equal(run("state.requests.length"), 1);
  run("state.waveElapsed = 10; spawnPlans()");
  assert.equal(run("state.requests.length"), visit + 2);
  const waiting = run("state.plans.length");
  run("spawnPlans()");
  assert.equal(run("state.plans.length"), waiting, "A full request list must defer scheduled work");
  const due = run("state.plans[0].at <= state.waveElapsed");
  run("completeRequest(state.requests[0]); spawnPlans()");
  assert.equal(run("state.requests.length"), due ? visit + 2 : visit + 1);
  assert.equal(run("state.visitFulfilled"), 1);
}
assert.deepEqual(Array.from(run("VISITS.map(visit => visit.goal)")), [3, 5, 8]);
assert.deepEqual(Array.from(run("VISITS.map(visit => visit.duration)")), [55, 85, 100]);
assert.deepEqual(Array.from(run("VISITS.map(visit => visit.patience)")), [24, 32, 30]);
assert.equal(/\$|earnings|tips/i.test(fs.readFileSync(path.join(root, "index.html"), "utf8")), false);
// Refill circles clear clockwise from twelve o'clock and hide when not refilling.
assert.equal(run("refillWedgePath(0)"), "");
assert.equal(run("refillWedgePath(1)"), "M8 8L8 0A8 8 0 1 1 8 16A8 8 0 1 1 8 0Z");
assert.equal(run("refillWedgePath(0.75)"), "M8 8L16 8A8 8 0 1 1 8 0Z");
assert.equal(run("refillWedgePath(0.5)"), "M8 8L8 16A8 8 0 0 1 8 0Z");
assert.equal(run("refillWedgePath(0.25)"), "M8 8L0 8A8 8 0 0 1 8 0Z");
assert.equal(run("window.TSAGAAN_SAR_UI_SVGS['refill-timer']"), fs.readFileSync(path.join(root, "assets/ui/items-refill-timer.svg"), "utf8"));
run("resetRun()");
assert.equal(run("refillVisuals.size"), 0);
run("startWave(0)");
assert.equal(run("refillVisuals.size"), 2);
const teaRefill = run("refillVisuals.get('tea')");
const buuzRefill = run("refillVisuals.get('buuz')");
assert.equal(teaRefill.fill.attributes.d, run("refillWedgePath(1)"));
assert.ok(Math.abs(parseFloat(teaRefill.root.style.left) / 100 * 688 - 236) < 0.001);
assert.ok(Math.abs(parseFloat(teaRefill.root.style.top) / 100 * 384 - 168) < 0.001);
assert.ok(Math.abs(parseFloat(buuzRefill.root.style.left) / 100 * 688 - 73) < 0.001);
assert.ok(Math.abs(parseFloat(buuzRefill.root.style.top) / 100 * 384 - 194) < 0.001);
run("state.teaRefillRemaining = 5; state.buuzRefillRemaining = 2.5; updateRefillVisuals()");
assert.equal(teaRefill.fill.attributes.d, run("refillWedgePath(0.5)"));
assert.equal(buuzRefill.fill.attributes.d, run("refillWedgePath(0.25)"));
run("state.paused = true");
for (let tick = 0; tick < 20; tick++) onUpdate();
assert.equal(teaRefill.fill.attributes.d, run("refillWedgePath(0.5)"));
run("state.paused = false; state.teaRefillRemaining = 0.01; state.buuzRefillRemaining = 3");
onUpdate();
assert.equal(teaRefill.root.removed, true);
assert.equal(run("refillVisuals.has('tea')"), false);
assert.equal(run("refillVisuals.has('buuz')"), true);
assert.equal(run("state.teaStock"), 3);
run("takeTeaBowl()");
assert.equal(run("refillVisuals.has('tea')"), true);
assert.equal(run("refillVisuals.get('tea').fill.attributes.d"), run("refillWedgePath(1)"));
run("state.teaRefillRemaining = 7; takeTeaBowl()");
assert.equal(run("state.teaRefillRemaining"), 7, "Taking another item must not restart an active refill");
run("player.pos.x = STATIONS.tea.x; player.pos.y = STATIONS.tea.y; setAsideLastItem(); setAsideLastItem()");
assert.equal(run("state.teaStock"), 3);
assert.equal(run("refillVisuals.has('tea')"), false);
run("state.phase = 'ending'; renderHud()");
assert.equal(run("refillVisuals.size"), 0);
assert.equal(buuzRefill.root.removed, true);
// Two dish requests can be carried together and washed after a longer trip.
run('resetRun(); startWave(1); timedRequests(46); state.plans = []; createRequest("clear", "guest0"); createRequest("clear", "guest1")');
run("player.pos.x = GUEST_SEATS[0].x; player.pos.y = GUEST_SEATS[0].y; nearbyAction().run(); player.pos.x = GUEST_SEATS[1].x; player.pos.y = GUEST_SEATS[1].y; nearbyAction().run()");
assert.equal(run("state.inventory.filter(item => item === 'dish').length"), 2);
assert.ok(run("['guest0', 'guest1'].every(target => feedbackVisuals.get(target)?.root.children[0].alt === 'Request fulfilled')"), "Both guests get happy when their dishes are picked up");
run("updateFeedbackVisuals(2); timedRequests(12)");
assert.ok(run("state.requests.every(request => request.remaining === 32 && request.stage === 'sink')"));
run("state.paused = true");
onUpdate();
assert.ok(run("state.requests.every(request => request.remaining === 32)"));
run("state.paused = false; player.pos.x = STATIONS.sink.x; player.pos.y = STATIONS.sink.y; nearbyAction().run(); nearbyAction().run()");
assert.equal(run("state.inventory.length"), 0);
assert.equal(run("state.visitFulfilled"), 2);
assert.equal(run("guestRequestVisuals.size"), 0);
assert.equal(run("feedbackVisuals.size"), 0, "Washing must not produce another guest reaction");
// Both outcomes walk to the empty chair without teleporting or offering a choice.
for (const outcome of ["win", "lose"]) {
  for (const [x, y] of [[310, 319], [115, 276], [480, 220], [585, 310]]) {
    run(`resetRun(); startWave(${outcome === "win" ? 2 : 0}); timedRequests(46); player.pos.x = ${x}; player.pos.y = ${y}; state.visitFulfilled = VISITS[state.waveIndex].goal - ${outcome === "win" ? 0 : 1}; addItem('tea'); finishWave()`);
    assert.equal(run("state.phase"), "ending");
    assert.equal(run("state.outcome"), outcome);
    assert.equal(run("state.inventory.length"), 0);
    assert.equal(run("player.pos.x"), x);
    assert.equal(run("player.pos.y"), y);
    assert.ok(run("endingRoute.length > 0"));
    assert.ok(run("endingRoute.slice(0, -1).every(point => walkable(point.x, point.y))"), "The route must use clear floor up to the final step into the seat");
    assert.equal(elements["ending-panel"].children.some(child => child.tag === "button"), false);
    run("keys.add('w'); keys.add('a')");
    for (let tick = 0; tick < 300 && run("state.ending") !== "sit"; tick++) {
      const before = run("({ ...player.pos })");
      onUpdate();
      const after = run("({ ...player.pos })");
      assert.ok(Math.hypot(after.x - before.x, after.y - before.y) <= 112 * 0.05 + 0.001);
    }
    assert.equal(run("state.ending"), "sit");
    assert.equal(run("player.pos.x"), 456);
    assert.equal(run("player.pos.y"), 302);
    assert.equal(run("playerFacing"), "back");
    assert.equal(run("playerMoving"), false);
    assert.ok(run("playerActor.z < furnitureActors[5].z"), "The empty chair must cover the seated player's lower body");
    onUpdate();
    assert.equal(run("player.pos.x"), 456);
    assert.equal(run("player.pos.y"), 302);
  }
}
run("resetRun()");
assert.equal(run("endingRoute.length"), 0);
// Zolgoh greets each guest without consuming service time or carried items.
for (let visit = 0; visit < 3; visit++) {
  run(`resetRun(); startWave(${visit}); addItem('tea'); addItem('buuz'); player.pos.x = STATIONS.door.x; player.pos.y = STATIONS.door.y; nearbyAction().run()`);
  assert.equal(run("state.phase"), "greeting");
  assert.equal(run("state.stats.completed"), 0);
  assert.equal(run("state.visitFulfilled"), 0);
  assert.equal(run("refillVisuals.size"), 2);
  assert.equal(run("guestActors.filter(actor => !actor.hidden).length"), 1);
  assert.equal(run("nearbyAction()"), null);
  const deadline = run("state.requests[0].remaining");
  const teaRefillBeforeGreeting = run("state.teaRefillRemaining");
  const buuzRefillBeforeGreeting = run("state.buuzRefillRemaining");
  for (let frame = 0; frame < 3; frame++) {
    assert.ok(loadedSprites[`body-right-zolgoh-${frame}`].startsWith("data:image/svg+xml;base64,"));
    for (let guest = 1; guest <= visit + 2; guest++) {
      assert.ok(loadedSprites[`guest${guest}-zolgoh-${frame}`].startsWith("data:image/svg+xml;base64,"));
    }
  }
  for (let tick = 0; tick < 12; tick++) onUpdate();
  assert.equal(run("state.greeting.frame"), 2);
  assert.equal(run("playerActor.name"), "body-right-zolgoh-2");
  assert.equal(run("guestActors[0].name"), "guest1-zolgoh-2");
  assert.ok(run("guestActors[0].z > playerActor.z"), "The elder's forearms draw above the supporting palms");
  assert.equal(run("state.requests[0].remaining"), deadline);
  assert.equal(run("state.waveElapsed"), 0);
  elements.pause.click();
  const gestureElapsed = run("state.greeting.elapsed");
  const gesturePosition = run("({ ...player.pos })");
  for (let tick = 0; tick < 20; tick++) onUpdate();
  assert.equal(run("state.greeting.elapsed"), gestureElapsed);
  assert.equal(run("player.pos.x"), gesturePosition.x);
  assert.equal(run("player.pos.y"), gesturePosition.y);
  elements.pause.click();
  finishGreeting();
  assert.equal(run("state.phase"), "service");
  assert.equal(run("state.greeting"), null);
  assert.equal(run("state.waveElapsed"), 0);
  assert.equal(run("state.stats.completed"), 1);
  assert.equal(run("state.stats.missed"), 0);
  assert.equal(run("state.visitFulfilled"), 0);
  assert.deepEqual(Array.from(run("state.inventory")), ["tea", "buuz"]);
  assert.equal(run("state.teaRefillRemaining"), teaRefillBeforeGreeting);
  assert.equal(run("state.buuzRefillRemaining"), buuzRefillBeforeGreeting);
  assert.ok(run("guestActors.every(actor => !actor.hidden)"));
  assert.ok(run("playerLayers.some(layer => layer.actor.name === 'item-tea')"));
  assert.ok(run("guestActors.every((_, index) => feedbackVisuals.get('guest' + index)?.root.children[0].alt === 'Request fulfilled')"));
  for (let guest = 1; guest <= visit + 2; guest++) {
    assert.ok(actors.some(actor => actor.name === `guest${guest}-zolgoh-2`));
  }
}
run("resetRun(); startWave(0); startZolgoh(); updateZolgoh(0.5); resetRun()");
assert.equal(run("state.greeting"), null);
assert.equal(run("state.phase"), "intro");
assert.equal(run("guestActors.length"), 0);
run("startWave(0); timedRequests(46)");
assert.equal(run("state.phase"), "service");
assert.equal(run("state.greeting"), null, "Guests seat themselves without zolgoh when the greeting was missed");
// The apartment is native SVG and the independent skyline progresses through the day.
assert.ok(loadedSprites.apartment.startsWith("data:image/svg+xml;base64,"));
const apartmentSvg = Buffer.from(loadedSprites.apartment.split(",")[1], "base64").toString();
assert.equal(apartmentSvg, fs.readFileSync(path.join(root, "assets/backgrounds/apartment.svg"), "utf8"));
assert.equal(/<image\b/.test(apartmentSvg), false);
assert.equal(/<image\b/.test(run("window.TSAGAAN_SAR_SKYLINE_SVG")), false);
assert.match(run("window.TSAGAAN_SAR_SKYLINE_SVG"), /id="building-lights"/);
assert.match(run("window.TSAGAAN_SAR_SKYLINE_SVG"), /id="skyline-covered-panes"/);
run("resetRun()");
assert.equal(run("skylineVisuals.day.attributes.opacity"), "1");
assert.equal(run("skylineVisuals.dusk.attributes.opacity"), "0");
assert.equal(run("skylineVisuals.night.attributes.opacity"), "0");
run("startWave(0); timedRequests(46); state.plans = []");
onUpdate();
assert.ok(run("state.skyProgress") > 0);
const skyProgressBeforePause = run("state.skyProgress");
elements.pause.click();
for (let tick = 0; tick < 20; tick++) onUpdate();
assert.equal(run("state.skyProgress"), skyProgressBeforePause);
elements.pause.click();
run("state.dayElapsed = DAY_DURATION * 0.5; updateSkyline()");
assert.equal(run("skylineVisuals.dusk.attributes.opacity"), "1");
assert.equal(run("skylineVisuals.night.attributes.opacity"), "0");
run("state.dayElapsed = DAY_DURATION * 0.75; updateSkyline()");
assert.equal(run("skylineVisuals.night.attributes.opacity"), "0.5");
run("resetRun(); startWave(1); startZolgoh()");
const skyDuringGreeting = run("state.skyProgress");
for (let tick = 0; tick < 20; tick++) onUpdate();
assert.equal(run("state.skyProgress"), skyDuringGreeting);
run("resetRun(); startWave(2); timedRequests(46); state.visitFulfilled = VISITS[2].goal; finishWave()");
assert.equal(run("state.outcome"), "win");
assert.equal(run("state.skyProgress"), 1);
assert.equal(run("skylineVisuals.night.attributes.opacity"), "1");
run("resetRun(); startWave(0); timedRequests(46); finishWave()");
assert.equal(run("state.outcome"), "lose");
assert.ok(run("state.skyProgress") < 1);
for (let tick = 0; tick < 40; tick++) onUpdate();
assert.equal(run("state.skyProgress"), 1, "An early loss also fades to night during the ending");
run("resetRun()");
assert.equal(run("state.skyProgress"), 0);
assert.equal(run("skylineVisuals.night.attributes.opacity"), "0");
// Every guest has an editable right profile; zolgoh mirrors it toward the player.
const guestColors = ["#80504e", "#70556c", "#9a794c", "#975f50"];
for (let guest = 1; guest <= 4; guest++) {
  const source = fs.readFileSync(path.join(root, `assets/characters/guests/guest-0${guest}/idle/guest-0${guest}-idle-right.svg`), "utf8");
  assert.match(source, /standing facing right/);
  assert.ok(source.includes(guestColors[guest - 1]));
  assert.equal(/id="braid"/.test(source), false);
  assert.ok(loadedSprites[`guest${guest}-idle-right`].startsWith("data:image/svg+xml;base64,"));
  const left = Buffer.from(loadedSprites[`guest${guest}-idle-left`].split(",")[1], "base64").toString();
  assert.match(left, /translate\(48 0\) scale\(-1 1\)/);
  for (let frame = 0; frame < 3; frame++) {
    const greeting = Buffer.from(loadedSprites[`guest${guest}-zolgoh-${frame}`].split(",")[1], "base64").toString();
    assert.match(greeting, /id="zolgoh-side-profile"/);
    assert.match(greeting, /translate\(48 0\) scale\(-1 1\)/);
    assert.match(greeting, /id="head"/);
    assert.equal(/arm-screen-left/.test(greeting), false);
  }
}
// The bedroom opens through a framed doorway, without allowing walks through solid walls.
for (const [x, y] of [[290, 183], [264, 183], [230, 183], [150, 100], [90, 108]]) {
  assert.equal(run(`walkable(${x}, ${y})`), true);
}
for (const [x, y] of [[264, 153], [264, 213], [150, 140], [230, 115], [150, 238], [150, 60], [400, 100]]) {
  assert.equal(run(`walkable(${x}, ${y})`), false);
}
run("resetRun(); startWave(0); player.pos.x = 290; player.pos.y = 183; addItem('tea'); keys.add('a')");
for (let tick = 0; tick < 10; tick++) onUpdate();
assert.ok(run("player.pos.x") < 257, "Normal left movement enters the bedroom");
assert.deepEqual(Array.from(run("state.inventory")), ["tea"]);
run("keys.clear(); keys.add('d')");
for (let tick = 0; tick < 10; tick++) onUpdate();
assert.ok(run("player.pos.x") > 278, "Normal right movement exits through the same doorway");
run("keys.clear(); player.pos.x = 264; player.pos.y = 183; updateCarryPositions()");
assert.ok(run("roomForegroundActors.find(actor => actor.name === 'bedroom-doorframe').z > playerActor.z"));
assert.ok(run("roomForegroundActors.find(actor => actor.name === 'bedroom-doorframe-far').z < playerActor.z"));
run("state.teaStock = 3; state.buuzStock = 3; refreshTeaCounter(); refreshBuuzCounter()");
assert.ok(run("teaBowlActors.every(actor => actor.z > roomForegroundActors.find(layer => layer.name === 'kitchen-counter-front').z)"));
assert.ok(run("buuzPlateActors.every(actor => actor.z > roomForegroundActors.find(layer => layer.name === 'kitchen-counter-front').z)"));
run("resetRun(); startWave(0); timedRequests(46); player.pos.x = 150; player.pos.y = 100; finishWave()");
assert.ok(run("endingRoute.length > 0"), "Ending navigation must work from the bedroom");
for (let tick = 0; tick < 400 && run("state.ending") !== "sit"; tick++) onUpdate();
assert.equal(run("state.ending"), "sit");
assert.equal(run("player.pos.x"), 456);
assert.equal(run("player.pos.y"), 302);
// Gameplay events dispatch the matching household and result cues.
context.audioEvents = [];
run("const originalAudioPlay = gameAudio.play; gameAudio.play = effect => { audioEvents.push(effect); originalAudioPlay(effect); }");
run("resetRun(); startWave(0); startZolgoh()");
finishGreeting();
run('state.plans = []; createRequest("tea", "guest0"); addItem("tea"); player.pos.x = GUEST_SEATS[0].x; player.pos.y = GUEST_SEATS[0].y; nearbyAction().run()');
run('createRequest("clear", "guest0"); nearbyAction().run(); player.pos.x = STATIONS.sink.x; player.pos.y = STATIONS.sink.y; nearbyAction().run()');
run('createRequest("buuz", "guest1", 1); timedRequests(2); state.teaRefillRemaining = 0.01; state.buuzRefillRemaining = 0.01');
onUpdate();
run("finishWave(); finishWave()");
for (const effect of ["arrival", "welcome", "tea", "pickup", "wash", "miss", "refill-tea", "refill-buuz", "lose"]) {
  assert.ok(context.audioEvents.includes(effect), `${effect} audio must be connected to gameplay`);
}
assert.equal(context.audioEvents.filter(effect => effect === "lose").length, 1);
console.log("Audio gameplay cues, bedroom traversal, side-facing zolgoh, skyline, ending routes, timers, and goals passed.");
