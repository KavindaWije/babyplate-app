const $ = (id) => document.getElementById(id);
const ALLERGENS = ["Milk", "Egg", "Wheat", "Fish", "Peanut", "Soy", "Sesame"];
const MEAL_ICONS = { Breakfast: "🌅", Lunch: "☀️", Dinner: "🌙" };
// The picture follows the main food in the recipe name, then in its ingredients.
const FOOD_ICONS = [[/eggplant|garden egg/i, "🍆"], [/fish|salmon/i, "🐟"], [/chicken|turkey/i, "🍗"], [/beef|pork|meatball|cottage pie/i, "🍖"], [/\beggs?\b|eggy|frittata|omelet|huevos/i, "🥚"],
  [/pancake|hotcake|toast|bread|roti|paratha|dosa|quesadilla|taco|tortilla|sandwich/i, "🥞"], [/noodle|udon|pasta|pastina|gnocchi|mac |fideo/i, "🍝"],
  [/soup|stew|broth|minestrone|sopa|chili/i, "🍲"], [/banana|plantain/i, "🍌"], [/apple/i, "🍎"], [/pear/i, "🍐"], [/mango|papaya|pawpaw/i, "🥭"], [/peach/i, "🍑"],
  [/avocado/i, "🥑"], [/carrot/i, "🥕"], [/pumpkin|squash|kabocha/i, "🍲"], [/sweet potato|yam/i, "🍠"], [/potato/i, "🥔"], [/corn|maize|polenta/i, "🌽"],
  [/spinach|broccoli|zucchini|pea|bean|dal|lentil/i, "🥦"], [/rice|congee|okayu|onigiri|khichdi|pongal|risotto/i, "🍚"], [/yogurt|curd|ricotta|paneer|tofu/i, "🥛"]];
const foodIcon = (name, ingredients) =>
  (FOOD_ICONS.find(([re]) => re.test(name)) ?? FOOD_ICONS.find(([re]) => re.test(ingredients)))?.[1] ?? "🥣";
const GROUP_ICONS = { Milk: "🍼", "Milk & dairy": "🥛", Dairy: "🧀", Supplements: "💊", Grains: "🌾", "Protein & iron": "🥚", Vegetables: "🥕", Fruits: "🍓", "Healthy fats": "🥑" };
// Saved choices are optional: storage can be blocked or hold bad data.
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

const favourites = new Set([].concat(load("babyplate.favs", [])));
const excluded = new Set([].concat(load("babyplate.hide", [])).filter((a) => ALLERGENS.includes(a)));

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function list(tag, items) {
  const node = el(tag);
  items.forEach((i) => node.append(el("li", i)));
  return node;
}

function fillSelect(select, allLabel, values) {
  select.append(new Option(allLabel, ""));
  values.forEach((v) => select.append(new Option(v, v)));
}

function renderGuide(age) {
  const g = MILK_STAGES.find((s) => age >= s.from && age <= s.to);
  $("guide").replaceChildren(
    el("h2", g.title),
    el("p", `🕒 ${g.feeds}`),
    el("p", `🥣 ${g.amount}`),
    list("ul", g.tips)
  );
}

function renderFoods(stageId) {
  $("foods").replaceChildren(...FOODS[stageId].map(([group, items]) => {
    const tile = el("div", "", "food");
    const icon = el("span", GROUP_ICONS[group], "food-icon");
    icon.setAttribute("aria-hidden", "true");
    tile.append(icon, el("dt", group), el("dd", items));
    return tile;
  }));
}

const LAST_STEP = "Cool until just warm, check there are no hard pieces, and stay with your baby while they eat.";

const recipeKey = (r) => `${r[0]}|${r[3]}`;
const isAllowed = (r) => !r[6].split(",").some((a) => excluded.has(a));

const recipeBody = (ingredients, steps) => [
  el("h4", "Ingredients"), list("ul", ingredients.split(";")),
  el("h4", "How to make it"), list("ol", [...steps, LAST_STEP])
];
const allergyNote = (allergens) => allergens ? [el("p", `⚠ Contains: ${allergens.replaceAll(",", ", ")}`, "allergy")] : [];

function openRecipe([country, , meal, name, ingredients, steps, allergens]) {
  const title = el("h2", `${foodIcon(name, ingredients)} ${name}`);
  title.id = "dialogTitle";
  $("dialogBody").replaceChildren(el("span", `${MEAL_ICONS[meal]} ${country} · ${meal}`, "tag"), title, ...allergyNote(allergens), ...recipeBody(ingredients, steps));
  $("recipeDialog").showModal();
  $("recipeDialog").scrollTop = 0;
}

// ── Weekly plan ──
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const savedPlans = load("babyplate.plans", {}); // one plan per age group and country

// Fills seven days of one meal. Keeps saved choices that still fit, then uses the least repeated recipes.
function planMeal(pool, saved) {
  const byKey = new Map(pool.map((r) => [recipeKey(r), r]));
  // With enough recipes for a full week, a saved repeat is dropped and filled with something new.
  const week = DAYS.map((_, d) => pool.length >= 7 && saved.indexOf(saved[d]) !== d ? undefined : byKey.get(saved[d]));
  const uses = (r) => week.filter((w) => w === r).length;
  for (let d = 0; d < 7; d++) {
    if (week[d] || !pool.length) continue;
    const others = pool.filter((r) => r !== week[d - 1] && r !== week[d + 1]);
    const choices = others.length ? others : pool;
    const fewest = Math.min(...choices.map(uses));
    const best = choices.filter((r) => uses(r) === fewest);
    week[d] = best[Math.floor(Math.random() * best.length)];
  }
  return week;
}

// Makes several new weeks and keeps the one where the most days change.
function newMealWeek(pool, old) {
  const same = (week) => week.filter((r, d) => r && recipeKey(r) === old[d]).length;
  const seen = (week) => week.filter((r) => r && old.includes(recipeKey(r))).length;
  return Array.from({ length: 40 }, () => planMeal(pool, [])).sort((a, b) => same(a) - same(b) || seen(a) - seen(b))[0];
}

// `fresh` lists the meals to plan again. The others stay as they are.
function renderWeek(stageId, country, fresh = []) {
  const id = `${stageId}|${country}`;
  const saved = savedPlans[id] ?? {};
  const plan = MEALS.map((meal) => {
    const old = Array.isArray(saved[meal]) ? saved[meal] : [];
    const pool = RECIPES.filter((r) => r[1] === stageId && r[2] === meal && (!country || r[0] === country) && isAllowed(r));
    return fresh.includes(meal) ? newMealWeek(pool, old) : planMeal(pool, old);
  });
  savedPlans[id] = Object.fromEntries(MEALS.map((meal, m) => [meal, plan[m].map((r) => r && recipeKey(r))]));
  save("babyplate.plans", savedPlans);

  const today = (new Date().getDay() + 6) % 7; // Monday is 0
  $("week").replaceChildren(...DAYS.map((day, d) => {
    const row = el("tr", "", d === today ? "today" : "");
    const head = el("th", day);
    head.scope = "row";
    if (d === today) head.append(el("span", "Today", "today-tag"));
    row.append(head, ...MEALS.map((meal, m) => {
      const cell = el("td", "", meal.toLowerCase());
      const recipe = plan[m][d];
      if (!recipe) { cell.append(el("span", "No recipe fits", "note")); return cell; }
      const button = el("button", "", "meal");
      button.type = "button";
      const icon = el("span", foodIcon(recipe[3], recipe[4]), "meal-icon");
      icon.setAttribute("aria-hidden", "true");
      const text = el("span");
      text.append(el("small", country ? meal : `${meal} · ${recipe[0]}`, country ? "phone-only" : ""), el("b", recipe[3]));
      button.append(icon, text);
      button.onclick = () => openRecipe(recipe);
      cell.append(button);
      return cell;
    }));
    return row;
  }));
}

function recipeCard([country, , meal, name, ingredients, steps, allergens]) {
  const card = el("article", "", `card recipe ${meal.toLowerCase()}`);
  const key = `${country}|${name}`;

  const fav = el("button", "", "fav");
  const showFav = () => {
    fav.textContent = favourites.has(key) ? "❤" : "♡";
    fav.setAttribute("aria-pressed", favourites.has(key));
  };
  fav.setAttribute("aria-label", `Favourite ${name}`);
  showFav();
  fav.onclick = () => {
    favourites.has(key) ? favourites.delete(key) : favourites.add(key);
    save("babyplate.favs", [...favourites]);
    // Only this heart changes, so a recipe being read stays open.
    $("favOnly").checked ? render() : showFav();
  };

  const details = el("details");
  details.append(el("summary", "Show recipe"), ...recipeBody(ingredients, steps));

  const art = el("div", foodIcon(name, ingredients), "art");
  art.setAttribute("aria-hidden", "true");

  card.append(art, fav, el("span", `${MEAL_ICONS[meal]} ${country} · ${meal}`, "tag"), el("h3", name));
  card.append(...allergyNote(allergens), details);
  return card;
}

function render() {
  const age = Number($("age").value);
  renderGuide(age);
  save("babyplate.age", age);

  const stage = STAGES.find((s) => age >= s.from && age <= s.to);
  renderFoods(stage ? stage.id : 0);
  $("recipeSection").hidden = !stage;
  $("toRecipes").hidden = !stage;
  $("milkOnly").hidden = !!stage;
  if (!stage) return;

  const country = $("country").value;
  const query = $("search").value.trim().toLowerCase();
  const foods = parseFoods(query); // so "eggs" and "yoghurt" also find "egg" and "yogurt"
  const matches = (text) => text.toLowerCase().includes(query) || (foods.length > 0 && foods.every((f) => hasFood(f, text)));

  const found = RECIPES.filter((r) =>
    r[1] === stage.id &&
    (!country || r[0] === country) &&
    (!query || matches(`${r[3]} ${r[4]}`)) &&
    (!$("favOnly").checked || favourites.has(`${r[0]}|${r[3]}`)) &&
    isAllowed(r)
  );
  renderWeek(stage.id, country);

  $("count").textContent = found.length
    ? `${found.length} recipe${found.length > 1 ? "s" : ""} for ${stage.label}`
    : "No recipes match. Try removing a filter.";
  $("recipes").replaceChildren(...found.map(recipeCard));
}

fillSelect($("country"), "All countries", COUNTRIES);

$("avoidAllergens").append(el("span", "Hide recipes with:"));
ALLERGENS.forEach((a) => {
  const box = el("input");
  box.type = "checkbox";
  box.autocomplete = "off"; // the saved choice below decides, not the browser's memory
  box.checked = excluded.has(a);
  box.onchange = () => {
    box.checked ? excluded.add(a) : excluded.delete(a);
    save("babyplate.hide", [...excluded]);
    clearResult();
    render();
  };
  const label = el("label");
  label.append(box, ` ${a}`);
  $("avoidAllergens").append(label);
});

AVOID.forEach(([food, why]) => {
  const li = el("li");
  li.append(el("strong", food), `: ${why}`);
  $("avoid").append(li);
});

function replan(meals) {
  const age = Number($("age").value);
  renderWeek(STAGES.find((s) => age >= s.from && age <= s.to).id, $("country").value, meals);
}
$("shuffle").onclick = () => replan(MEALS);
document.querySelectorAll(".new-meal").forEach((b) => { b.onclick = () => replan([b.dataset.meal]); });
$("closeDialog").onclick = () => $("recipeDialog").close();
// A click on the dialog itself, not its contents, is a click on the dark area around it.
$("recipeDialog").onclick = (event) => { if (event.target === $("recipeDialog")) $("recipeDialog").close(); };

// ── Recipe from the ingredients a parent has ──
const SAME_FOOD = [["ragi", "kurakkan", "finger millet"], ["curd", "yogurt", "yoghurt"], ["zucchini", "courgette"], ["dal", "dhal", "lentil", "parippu", "masoor", "moong", "toor"],
  ["papaya", "pawpaw"], ["sweetcorn", "corn"], ["eggplant", "brinjal", "aubergine"], ["lauki", "bottle gourd"], ["suji", "sooji", "rava", "semolina"], ["pumpkin", "squash", "kabocha"], ["oat", "oatmeal"], ["yam", "yam tuber"]];
const singular = (w) => w.replace(/(o|ch|sh|x|ss)es$/, "$1").replace(/ies$/, "y").replace(/([^s])s$/, "$1");
const wordTest = (words) => new RegExp(`\\b(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/y$/, "(y|ie)")).join("|")})(s|es)?\\b`, "i");

// Different foods that share a word, e.g. "potato" should not find sweet potato.
const NOT_SAME = { potato: /sweet potato/gi, milk: /(coconut|breast) milk/gi, egg: /garden egg|eggplant/gi, butter: /peanut butter|butter bean/gi };
const hasFood = (food, text) => food.test.test(NOT_SAME[food.name] ? text.replace(NOT_SAME[food.name], "") : text);
const toFood = (name) => ({ name, test: wordTest(SAME_FOOD.find((g) => g.includes(name)) ?? [name]) });

const ALL_INGREDIENTS = RECIPES.map((r) => r[4]).join(";");
const isKnown = (name) => hasFood(toFood(name), ALL_INGREDIENTS);
// Words that describe a food but do not name one
const FILLER = /^(\d.*|[½¼¾⅓]+|g|kg|ml|cups?|tbsp|tsp|of|a|an|the|some|with|or|my|few|little|half|ripe|fresh|soft|small|large|big|cooked|boiled|raw|chopped|minced|grated|boneless|plain|whole|pieces?|slices?|handful)$/;

// Understands "2 eggs, ripe bananas" and also "banana ragi egg" with no commas.
function parseFoods(text) {
  const names = text.toLowerCase().split(/,|;|\n|&|\band\b/).flatMap((part) => {
    const words = part.split(/\s+/).filter((w) => w && !FILLER.test(w)).map(singular);
    const found = [];
    for (let i = 0; i < words.length;) {
      // The longest known name first, so "sweet potato" is not read as "potato"
      const size = [3, 2, 1].find((n) => i + n <= words.length && isKnown(words.slice(i, i + n).join(" ")));
      if (size) found.push(words.slice(i, i + size).join(" "));
      i += size ?? 1;
    }
    return found.length ? found : [words.join(" ")];
  });
  return [...new Set(names)].filter((n) => n.length > 1).map(toFood);
}

function matchRecipes(foods, meal, stageId) {
  const country = $("country").value;
  return RECIPES.filter((r) => r[1] === stageId && r[2] === meal && isAllowed(r) && (!country || r[0] === country)).map((recipe) => {
    const items = recipe[4].split(";").filter((i) => !/\bwater$|^water|^pinch|\boil$/i.test(i));
    const used = foods.filter((f) => items.some((i) => hasFood(f, i)));
    const missing = items.filter((i) => !foods.some((f) => hasFood(f, i)));
    return { recipe, used, missing };
  }).filter((m) => m.used.length).sort((x, y) => y.used.length - x.used.length || x.missing.length - y.missing.length).slice(0, 3);
}

const unsafeNote = (text) => /\b(honey|salt|sugar|jaggery)\b/i.test(text)
  ? [el("p", "⚠ Leave out honey, salt, sugar and jaggery. Honey is dangerous for babies under 12 months.", "allergy")] : [];

function showMatches(foods, meal, stageId) {
  const [best, ...others] = matchRecipes(foods, meal, stageId);
  if (!best) return [el("p", `No ${meal.toLowerCase()} here uses those foods. Try simpler words such as "rice" or "carrot", another meal, or fewer filters.`)];
  const [country, , , name, ingredients, steps, allergens] = best.recipe;
  const parts = [
    el("span", `${MEAL_ICONS[meal]} ${country} · ${meal}`, "tag"), el("h2", `${foodIcon(name, ingredients)} ${name}`),
    el("p", `✅ Uses your: ${best.used.map((f) => f.name).join(", ")}`),
    ...(best.missing.length ? [el("p", `🛒 You also need: ${best.missing.join(", ")}`)] : []),
    ...allergyNote(allergens), ...recipeBody(ingredients, steps)
  ];
  if (others.length) {
    const row = el("div", "", "others");
    row.append(...others.map(({ recipe }) => {
      const button = el("button", `${foodIcon(recipe[3], recipe[4])} ${recipe[3]}`);
      button.type = "button";
      button.onclick = () => openRecipe(recipe);
      return button;
    }));
    parts.push(el("h4", "Other ideas with your foods"), row);
  }
  return parts;
}

async function askAI(request) {
  const response = await fetch("/api/recipe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(50_000),
    body: JSON.stringify(request)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

let latestRequest = 0;
function clearResult() {
  latestRequest++; // an answer still on its way was made for the old choices, so it is ignored
  $("aiResult").hidden = true;
  $("aiResult").replaceChildren();
  $("aiButton").disabled = false;
}

$("aiForm").onsubmit = async (event) => {
  event.preventDefault();
  clearResult();
  const request = latestRequest;
  const result = $("aiResult");
  const age = Number($("age").value);
  const stageId = STAGES.find((s) => age >= s.from && age <= s.to).id;
  const meal = $("aiMeal").value;
  const text = $("aiIngredients").value;
  const matches = () => showMatches(parseFoods(text), meal, stageId);
  const show = (...parts) => {
    result.replaceChildren(...unsafeNote(text), ...parts);
    result.hidden = false;
    result.scrollIntoView({ block: "nearest" });
  };

  // server.js marks the page when it can make AI recipes. Hosted online, the built-in recipes are used.
  if (document.body.dataset.ai !== "on") return show(...matches());

  const waiting = el("p", "Cooking up an idea…");
  waiting.setAttribute("aria-live", "off"); // stops screen readers from reading every second aloud
  const started = Date.now();
  const timer = setInterval(() => {
    waiting.textContent = `Cooking up an idea… ${Math.round((Date.now() - started) / 1000)}s (can take up to 45 seconds)`;
  }, 1000);
  show(waiting);
  $("aiButton").disabled = true;
  try {
    const data = await askAI({ age, meal, country: $("country").value, ingredients: text, avoid: [...excluded] });
    if (request !== latestRequest) return;
    show(
      el("span", `✨ AI recipe · ${meal} · ${age} months`, "tag"), el("h2", data.name),
      ...allergyNote(data.allergens.join(",")),
      el("h4", "Ingredients"), list("ul", data.ingredients),
      el("h4", "How to make it"), list("ol", data.steps),
      el("p", "AI-written, not reviewed by a doctor.", "note")
    );
  } catch (error) {
    if (request !== latestRequest) return;
    const reason = error.name === "TimeoutError" ? "The AI is taking too long."
      : error instanceof TypeError ? "Cannot reach the AI."
      : error.message;
    show(el("p", `${reason} Here is the best match from the built-in recipes.`, "note"), ...matches());
  } finally {
    clearInterval(timer);
    if (request === latestRequest) $("aiButton").disabled = false;
  }
};
// A recipe made for one age must not stay on screen for another.
$("age").addEventListener("input", clearResult);

for (let m = 0; m <= 24; m++) {
  $("age").append(new Option(m === 0 ? "Newborn" : `${m} month${m > 1 ? "s" : ""}`, m));
}
const savedAge = Number(load("babyplate.age", 6));
$("age").value = Number.isInteger(savedAge) && savedAge >= 0 && savedAge <= 24 ? savedAge : 6;
["age", "country", "search", "favOnly"].forEach((id) => $(id).addEventListener("input", render));
render();
