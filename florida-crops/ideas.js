// Ideas for what to do with in-season produce. Rules below come from the pages in SRC; anything not
// confirmed there is phrased as a question to ask FDACS. This is not legal advice.
window.SRC={
  fs425:{t:"UF/IFAS: Florida Cottage Food Law (FS425)",u:"https://ask.ifas.ufl.edu/publication/FS425"},
  fdacs:{t:"FDACS: Cottage Food Operations",u:"https://ccmedia.fdacs.gov/content/download/70108/file/Cottage-Food-Operations.pdf"},
  stat:{t:"Florida Statute 500.80",u:"https://www.flsenate.gov/Laws/Statutes/2025/0500.80"},
  juice:{t:"FDA: Juice HACCP questions and answers",u:"https://www.fda.gov/food/guidance-documents-regulatory-information-topic/guidance-industry-questions-and-answers-juice-haccp-regulation"},
  fda:{t:"FDA: Selecting and serving produce safely",u:"https://www.fda.gov/food/buy-store-serve-safe-food/selecting-and-serving-produce-safely"}
};
window.TIERS={
  cottage:{t:"Cottage food list",cls:"",d:"On the cottage food list, so no state food permit if you follow its rules."},
  permit:{t:"FDACS permit needed",cls:"red",d:"Not allowed as a cottage food. Plan on a permit, a permitted kitchen and an inspection."},
  confirm:{t:"Ask FDACS first",cls:"amber",d:"Not clearly on the cottage list. Get an answer from FDACS before you spend money."},
  fresh:{t:"Fresh sale",cls:"blue",d:"Selling the whole produce as is. Confirm county, market and roadside rules."}
};
const COTTAGE_RULES=[
 "Sales cap of $250,000 a year, sold prepackaged and labeled, and no wholesale (Statute 500.80).",
 "Label needs your name and address, product name, ingredients by weight, net weight, allergens, and the statement 'Made in a cottage food operation that is not subject to Florida's food safety regulations' (Statute 500.80).",
 "Internet and mail-order sales are allowed by the statute, but UF/IFAS says cottage products cannot be shipped to consumers outside Florida. Treat out-of-state as a no unless FDACS says otherwise."
];
const FRESH_SAFETY=[
 "Scrub firm produce such as melons under running water with a clean produce brush, then dry it. FDA advises against soap, detergent or produce wash.",
 "Keep cut or perishable produce in a clean refrigerator at 40°F or below, and check it with a thermometer."
];
window.PLAYS={
 "Watermelon":[
  {id:"wm-fresh",name:"Resell whole melons",tier:"fresh",idea:"Buy by the load, sell whole melons at markets, roadside or to restaurants. Lowest rules and the fastest to start.",
   rules:["Whole, uncut produce is the simplest route. Ask your county and the market about stand or roadside rules, and ask FDACS whether selling cut slices needs a permit."],
   safety:FRESH_SAFETY,costs:["Table, tent or truck space","Market or event fee","Bags and signs","Shrink: melons you cannot sell in time (you threw some out last season, so budget for it)","Your time and fuel"],src:["fda"]},
  {id:"wm-juice",name:"Freeze concentrated juice and ship out of state",tier:"permit",idea:"Juice, freeze and ship to buyers in New Jersey and other states. Highest upside per melon, highest compliance cost.",
   rules:["FDACS says juicing and bottling produce needs an FDACS food permit, and juice is not allowed under the cottage food law.",
    "FDA's juice HACCP rule covers juice sold wholesale or across state lines. Only retail operations that sell juice directly to consumers are exempt, and a business that sells to other businesses does not count as retail. Selling to a New Jersey business is wholesale.",
    "Ask FDACS whether shipping to individual customers counts as retail, what heat treatment or process your juice needs, and what the receiving state requires."],
   safety:["Scrub whole melons with a produce brush under running water before you cut them, with no soap.","Keep cut melon and juice at 40°F or below until it is frozen.","Ask FDACS what kill step (pasteurization or an approved process) your juice needs. Freezing alone is not a kill step to count on.","Plan the cold chain: keep it frozen from your freezer to the customer's door, and test-ship one box to yourself first."],
   costs:["FDACS food permit and inspection fees","Permitted or inspected kitchen, or rent one","Juice HACCP plan and training","Process equipment such as a pasteurizer, if required","Food-grade bottles or bags, labels","Freezer space","Insulated box, dry ice or gel packs, carrier cost","Product liability insurance","Your time"],src:["fdacs","juice","fda"]},
  {id:"wm-dry",name:"Dried watermelon snack",tier:"confirm",idea:"Dehydrate slices into a shelf-stable snack sold in Florida.",
   rules:["Dried fruits are on the cottage food list (UF/IFAS), but watermelon is not named, so ask FDACS that it qualifies.",...COTTAGE_RULES],
   safety:["Wash and scrub the rind first, then slice.","Dry until no moist spots remain. Dried fruit is allowed because it needs no refrigeration, so ask your county extension office for drying times and how to check dryness.","Package in clean, sealed bags."],
   costs:["Dehydrator or oven time and electricity","Bags, labels, label printing","Yield loss: watermelon is mostly water, so many melons make little dried product","Your time"],src:["fs425","stat"]},
  {id:"wm-jelly",name:"Watermelon jelly or preserves",tier:"confirm",idea:"Cook watermelon into jelly or preserves for markets and online sales inside Florida.",
   rules:["Fruit jams, jellies, preserves and fruit butters are on the cottage list (UF/IFAS). Ask FDACS that a watermelon recipe qualifies.","Pickles, including rind pickles, and other acidified foods are not allowed as cottage foods.",...COTTAGE_RULES],
   safety:["Use a tested recipe from a university extension, not a guess.","Wash and scrub melons first, use clean jars and lids, and label allergens."],
   costs:["Jars, lids, labels","Sugar, pectin, lemon","Stove and gas time","Your time"],src:["fs425","fdacs","stat"]},
  {id:"wm-ice",name:"Sorbet, popsicles or ice cream",tier:"permit",idea:"Use melons for frozen treats.",
   rules:["UF/IFAS says dairy products and ice products are prohibited as cottage foods, so plan on a permit and a permitted kitchen."],
   safety:["Same melon washing and 40°F rules as above.","Ask FDACS about pasteurization and freezer temperature requirements for frozen desserts."],
   costs:["FDACS permit and permitted kitchen","Freezer capacity","Cups, sticks, labels","Your time"],src:["fs425","fda"]}
 ],
 "Strawberry":[
  {id:"sb-fresh",name:"Resell fresh flats",tier:"fresh",idea:"Buy flats directly and resell at markets, to restaurants and to neighbors. Berries spoil fast, so sell within days.",
   rules:["Whole fresh berries are the simplest route. Confirm market, roadside and county rules."],
   safety:["Keep berries in a clean refrigerator at 40°F or below, and refrigerate promptly.","Sort out moldy berries so they do not spread to the rest."],
   costs:["Cooler and ice","Containers","Market fee","Shrink from spoilage","Your time"],src:["fda"]},
  {id:"sb-frozen",name:"Freeze whole berries",tier:"confirm",idea:"Flash-freeze berries to sell later, past the season.",
   rules:["UF/IFAS does not address frozen fruit, and refrigerated foods are generally not allowed as cottage foods. Ask FDACS whether frozen berries need a permit."],
   safety:["Wash, drain and dry, then freeze.","Keep them frozen from your freezer to the buyer."],
   costs:["Freezer space","Bags and labels","Possible permit","Your time"],src:["fs425","fda"]},
  {id:"sb-dry",name:"Dried or freeze-dried berries",tier:"confirm",idea:"Shelf-stable snack with a long shelf life.",
   rules:["Dried fruits are on the cottage list. Freeze-dried is not named, so ask FDACS.",...COTTAGE_RULES],
   safety:["Wash first, dry fully, and seal in clean bags.","Ask what moisture level counts as shelf-stable."],
   costs:["Dehydrator or freeze-dryer cost and power","Bags, labels","Your time"],src:["fs425","stat"]},
  {id:"sb-jam",name:"Strawberry jam",tier:"cottage",idea:"A classic cottage food. Sell at markets and online inside Florida.",
   rules:["Fruit jams, jellies and preserves are on the cottage list (UF/IFAS).",...COTTAGE_RULES],
   safety:["Use a tested recipe from a university extension.","Clean jars and lids, correct headspace and a proper seal."],
   costs:["Jars, lids, labels","Sugar, pectin, lemon","Your time"],src:["fs425","stat"]}
 ],
 "Blueberry":[
  {id:"bb-fresh",name:"Resell fresh pints",tier:"fresh",idea:"Buy flats or u-pick surplus and resell in pints.",
   rules:["Whole fresh berries are the simplest route. Confirm market, roadside and county rules."],
   safety:FRESH_SAFETY,costs:["Pint containers","Cooler","Market fee","Shrink","Your time"],src:["fda"]},
  {id:"bb-frozen",name:"Freeze berries",tier:"confirm",idea:"Freeze and sell past the season.",
   rules:["UF/IFAS does not address frozen fruit. Ask FDACS whether frozen berries need a permit."],
   safety:["Wash, drain, dry and freeze, and keep them frozen to the buyer."],costs:["Freezer space","Bags, labels","Possible permit","Your time"],src:["fs425"]},
  {id:"bb-jam",name:"Blueberry jam",tier:"cottage",idea:"Cottage-friendly and shelf-stable.",
   rules:["Fruit jams, jellies and preserves are on the cottage list (UF/IFAS).",...COTTAGE_RULES],
   safety:["Use a tested recipe from a university extension.","Clean jars and lids, proper seal."],costs:["Jars, lids, labels","Sugar, pectin","Your time"],src:["fs425","stat"]},
  {id:"bb-muffin",name:"Blueberry muffins or baked goods",tier:"confirm",idea:"Bake with the berries.",
   rules:["FDACS lists muffins with fresh or frozen homegrown fruit. Berries you buy are not homegrown, so ask FDACS whether purchased berries qualify.",...COTTAGE_RULES],
   safety:["Bake fully, cool, package, and list allergens such as wheat, egg and milk."],costs:["Ingredients","Packaging, labels","Your time"],src:["fdacs","stat"]}
 ]
};
window.GENERIC_FRUIT=[
  {id:"g-fresh",name:"Resell fresh",tier:"fresh",idea:"Buy by the case, resell at markets or to restaurants.",rules:["Whole produce is the simplest route. Confirm county and market rules."],safety:FRESH_SAFETY,costs:["Cooler or truck space","Containers","Market fee","Shrink","Your time"],src:["fda"]},
  {id:"g-jam",name:"Jam, jelly or preserves",tier:"cottage",idea:"Cottage-friendly and shelf-stable.",rules:["Fruit jams, jellies and preserves are on the cottage list (UF/IFAS). Ask FDACS if your fruit and recipe qualify.",...COTTAGE_RULES],safety:["Use a tested recipe from a university extension.","Clean jars and lids, proper seal."],costs:["Jars, lids, labels","Sugar, pectin","Your time"],src:["fs425","stat"]},
  {id:"g-dry",name:"Dried fruit",tier:"cottage",idea:"Dehydrate for a shelf-stable snack.",rules:["Dried fruits are on the cottage list (UF/IFAS).",...COTTAGE_RULES],safety:["Wash first, dry until no moist spots remain, seal in clean bags."],costs:["Dehydrator and power","Bags, labels","Yield loss","Your time"],src:["fs425","stat"]}
];
window.GENERIC_VEG=[
  {id:"v-fresh",name:"Resell fresh by the case or bag",tier:"fresh",idea:"Buy by the case, resell at markets, to restaurants or in bags.",rules:["Whole produce is the simplest route. Confirm county and market rules."],safety:FRESH_SAFETY,costs:["Cooler or truck space","Bags","Market fee","Shrink","Your time"],src:["fda"]}
];
