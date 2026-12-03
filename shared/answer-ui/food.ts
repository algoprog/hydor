// Answer UIs for food, fitness and health: recipes, nutrition labels, meal plans, workouts, lab results, medicines, sleep, pace.
import type { AnswerUiSpec } from './types.ts';

export const FOOD: AnswerUiSpec[] = [
  {
    id: 'recipe',
    title: 'Recipe',
    group: 'food',
    use: 'A recipe to cook from: ingredients that scale with the servings, tick-off steps with timers, tips and nutrition.',
    keywords: 'recipe cook cooking dish ingredients method bake meal how to make food servings',
    shape: `{
  title: string
  image?: image
  description?: md
  servings?: number                       // the amounts scale when the user changes it
  time?: { prep?: string, cook?: string, total?: string }   // "15 min"
  difficulty?: "easy" | "medium" | "hard"
  tags?: string[]
  ingredients: (Ingredient | { group: string, items: Ingredient[] })[]
  steps: (md | { text: md, timer?: number, image?: image })[]   // timer: minutes, a countdown the user starts
  tips?: md[]
  nutrition?: { calories?: number, protein?: string, carbs?: string, fat?: string, fiber?: string }   // per serving
  source?: { name: string, url?: url }
}
Ingredient = { item: string, amount?: number, unit?: string, note?: string }   // amount as a number (0.5, not "1/2")`,
    example: {
      title: 'Shakshuka',
      image: 'https://www.themediterraneandish.com/wp-content/uploads/2026/05/TMD-Shakshuka-Leads-04.jpg',
      description: 'Eggs poached in a spiced tomato and pepper sauce: one pan, half an hour, good at any meal.',
      servings: 4,
      time: { prep: '10 min', cook: '25 min', total: '35 min' },
      difficulty: 'easy',
      tags: ['Vegetarian', 'One pan', 'Gluten-free'],
      ingredients: [
        { group: 'Sauce', items: [
          { item: 'olive oil', amount: 3, unit: 'tbsp' },
          { item: 'onion', amount: 1, note: 'diced' },
          { item: 'red bell peppers', amount: 2, note: 'sliced' },
          { item: 'garlic cloves', amount: 3, note: 'minced' },
          { item: 'ground cumin', amount: 1, unit: 'tsp' },
          { item: 'sweet paprika', amount: 1.5, unit: 'tsp' },
          { item: 'crushed tomatoes', amount: 800, unit: 'g' },
        ] },
        { group: 'To finish', items: [
          { item: 'eggs', amount: 6 },
          { item: 'feta', amount: 60, unit: 'g', note: 'crumbled' },
          { item: 'parsley or cilantro', note: 'a handful, chopped' },
        ] },
      ],
      steps: [
        { text: 'Warm the oil in a large skillet over medium heat; cook the onion and peppers until soft.', timer: 8 },
        'Stir in the garlic, cumin and paprika for a minute, until fragrant.',
        { text: 'Add the tomatoes, season with salt and pepper, and simmer until slightly thickened.', timer: 10 },
        { text: 'Make six wells in the sauce, crack an egg into each, cover and cook until the whites set.', timer: 6 },
        'Scatter the feta and herbs over it and serve from the pan with bread.',
      ],
      tips: ['Take it off the heat while the yolks still wobble: they keep cooking in the hot pan.', 'A spoon of harissa in the sauce makes it smoky and hot.'],
      nutrition: { calories: 290, protein: '15 g', carbs: '18 g', fat: '18 g', fiber: '5 g' },
    },
  },
  {
    id: 'nutrition',
    title: 'Nutrition facts',
    group: 'food',
    use: 'A nutrition facts label for a food or dish: serving, calories, each nutrient with its share of the daily value, and where the calories come from.',
    keywords: 'nutrition facts label calories macros protein fat carbs sugar sodium fiber vitamins daily value healthy',
    shape: `{
  name?: string                // the food
  serving?: string             // "1 medium (57 g)"
  calories: number
  nutrients: {
    name: string               // "Total fat", "Saturated fat", "Sodium", "Vitamin D"
    amount: number | string
    unit?: string              // "g", "mg", "mcg"
    dv?: number                // % of the daily value
    indent?: boolean           // a part of the one above (saturated fat under total fat)
  }[]                          // in label order: fats, cholesterol, sodium, carbohydrates, protein, then vitamins and minerals
  note?: md
}`,
    example: {
      name: 'Butter croissant',
      serving: '1 medium (57 g)',
      calories: 231,
      nutrients: [
        { name: 'Total fat', amount: 12, unit: 'g', dv: 15 },
        { name: 'Saturated fat', amount: 6.6, unit: 'g', dv: 33, indent: true },
        { name: 'Trans fat', amount: 0.4, unit: 'g', indent: true },
        { name: 'Cholesterol', amount: 38, unit: 'mg', dv: 13 },
        { name: 'Sodium', amount: 424, unit: 'mg', dv: 18 },
        { name: 'Total carbohydrate', amount: 26, unit: 'g', dv: 9 },
        { name: 'Dietary fiber', amount: 1.5, unit: 'g', dv: 5, indent: true },
        { name: 'Total sugars', amount: 6.4, unit: 'g', indent: true },
        { name: 'Protein', amount: 4.7, unit: 'g' },
        { name: 'Calcium', amount: 21, unit: 'mg', dv: 2 },
        { name: 'Iron', amount: 1.2, unit: 'mg', dv: 6 },
        { name: 'Potassium', amount: 67, unit: 'mg', dv: 2 },
      ],
      note: 'Values from USDA FoodData Central. One croissant holds a third of a day’s saturated fat.',
    },
  },
  {
    id: 'meal-plan',
    title: 'Meal plan',
    group: 'food',
    use: 'The week’s meals as a grid (a day at a time when narrow) with calories per meal and day, and a shopping list to tick off.',
    keywords: 'meal plan weekly menu meal-prep diet breakfast lunch dinner what to eat shopping list groceries calories',
    shape: `{
  title?: string
  days: {
    day: string                // "Mon", or a date
    meals: { meal: string, name: string, kcal?: number, note?: string, image?: image }[]   // meal: "Breakfast"
  }[]
  shopping?: { group?: string, items: string[] }[]   // group: "Produce"; items: "Lemons, 6"
}`,
    example: {
      title: 'A Mediterranean week',
      days: [
        { day: 'Mon', meals: [{ meal: 'Breakfast', name: 'Greek yogurt with honey and walnuts', kcal: 380 }, { meal: 'Lunch', name: 'Lentil soup with feta and bread', kcal: 560 }, { meal: 'Dinner', name: 'Baked sea bream with lemon potatoes', kcal: 720 }] },
        { day: 'Tue', meals: [{ meal: 'Breakfast', name: 'Overnight oats with apple and cinnamon', kcal: 400 }, { meal: 'Lunch', name: 'Chickpea salad with cucumber and parsley', kcal: 520 }, { meal: 'Dinner', name: 'Chicken souvlaki with tzatziki and pita', kcal: 780, note: 'Make extra for Wednesday' }] },
        { day: 'Wed', meals: [{ meal: 'Breakfast', name: 'Spinach and feta omelette', kcal: 390 }, { meal: 'Lunch', name: 'Souvlaki wrap with the leftovers', kcal: 600 }, { meal: 'Dinner', name: 'Tomatoes stuffed with rice and herbs', kcal: 650 }] },
        { day: 'Thu', meals: [{ meal: 'Breakfast', name: 'Yogurt with figs and oats', kcal: 360 }, { meal: 'Lunch', name: 'Greek salad with wholegrain bread', kcal: 540 }, { meal: 'Dinner', name: 'Shrimp saganaki with orzo', kcal: 740 }] },
        { day: 'Fri', meals: [{ meal: 'Breakfast', name: 'Toast with tahini and banana', kcal: 420 }, { meal: 'Lunch', name: 'White bean soup', kcal: 560 }, { meal: 'Dinner', name: 'Homemade vegetable pizza', kcal: 820 }] },
        { day: 'Sat', meals: [{ meal: 'Breakfast', name: 'Shakshuka with bread', kcal: 450 }, { meal: 'Lunch', name: 'Halloumi and roast vegetable bowl', kcal: 610 }, { meal: 'Dinner', name: 'Moussaka with green salad', kcal: 800 }] },
        { day: 'Sun', meals: [{ meal: 'Breakfast', name: 'Pancakes with berries and yogurt', kcal: 480 }, { meal: 'Lunch', name: 'Roast chicken with potatoes and greens', kcal: 750 }, { meal: 'Dinner', name: 'Tomato and bean soup', kcal: 420, note: 'Cook a double batch for Monday' }] },
      ],
      shopping: [
        { group: 'Produce', items: ['Tomatoes, 2 kg', 'Cucumbers, 3', 'Lemons, 6', 'Spinach, 300 g', 'Potatoes, 1.5 kg', 'Parsley and dill'] },
        { group: 'Dairy and eggs', items: ['Greek yogurt, 1 kg', 'Feta, 400 g', 'Halloumi, 250 g', 'Eggs, 12'] },
        { group: 'Fish and meat', items: ['Sea bream, 2 whole', 'Chicken thighs, 800 g', 'Shrimp, 400 g', 'Whole chicken, 1.6 kg'] },
        { group: 'Pantry', items: ['Red lentils, 500 g', 'White beans, 500 g', 'Chickpeas, 2 cans', 'Orzo, 500 g', 'Wholegrain pita', 'Tahini'] },
      ],
    },
  },
  {
    id: 'workout',
    title: 'Workout',
    group: 'food',
    use: 'A workout to follow: sets, reps and weights to tick off as you go, countdowns for timed moves and rests, a warm-up and a cool-down.',
    keywords: 'workout exercise routine training gym fitness strength sets reps circuit hiit interval timer rest home',
    shape: `{
  title: string
  duration?: string            // "40 min"
  level?: string               // "Beginner"
  warmup?: md
  exercises: {
    name: string
    sets?: number              // 1 unless set
    reps?: string              // "10", "8–12", "10 each side"
    time?: number              // seconds, for a timed move (a plank): each set is a countdown
    rest?: number              // seconds between sets: a countdown starts when a set is ticked
    weight?: string            // "12 kg"
    note?: md
    image?: image
    video?: url
  }[]
  cooldown?: md
}`,
    example: {
      title: 'Full-body strength with dumbbells',
      duration: '40 min',
      level: 'Beginner',
      warmup: 'Five minutes: march on the spot, circle your arms, then 10 bodyweight squats and 10 hip hinges.',
      exercises: [
        { name: 'Goblet squat', sets: 3, reps: '10', weight: '12 kg', rest: 90, note: 'Hold the dumbbell at your chest and sit back until your thighs are level with the floor.' },
        { name: 'Push-up', sets: 3, reps: '8–12', rest: 60, note: 'On your knees, or hands on a bench, until full ones feel easy.' },
        { name: 'Romanian deadlift', sets: 3, reps: '10', weight: '2 × 10 kg', rest: 90, note: 'Soft knees and a flat back: push your hips back until you feel your hamstrings.' },
        { name: 'One-arm row', sets: 3, reps: '10 each side', weight: '12 kg', rest: 60 },
        { name: 'Plank', sets: 3, time: 40, rest: 30, note: 'A straight line from head to heels; squeeze your glutes.' },
        { name: 'Glute bridge', sets: 2, reps: '15', rest: 45 },
      ],
      cooldown: 'Five minutes of easy stretches, 30 seconds each: hamstrings, quads, chest and hips.',
    },
  },
  {
    id: 'training-plan',
    title: 'Training plan',
    group: 'food',
    use: 'A program over weeks (running, strength, a study or rehab plan): weeks by days with each session’s kind, amount and intensity, the weekly load drawn, sessions ticked off and kept, and the current week marked.',
    keywords: 'training plan program marathon 10k running schedule couch to 5k strength progression mileage weeks periodization taper rehab study plan block',
    shape: `{
  title?: string
  start?: date                 // the Monday of week 1: the week we are in is marked
  unit?: string                // what amount counts, summed as each week's load: "km", "min", "pages"
  weeks: {
    label?: string             // "Base", "Build", "Taper"
    note?: md
    sessions: {
      day: number | string     // 0 or "Mon" for Monday, to 6 or "Sun"
      title: string            // "Easy run", "Long run", "Rest"
      kind?: string            // "easy", "tempo", "intervals", "long", "strength", "rest", "race"
      amount?: number          // in the unit; left out for a session that adds no load
      intensity?: "easy" | "moderate" | "hard"
      note?: md
    }[]
  }[]
}`,
    example: {
      title: '10K in six weeks',
      start: '2026-11-30',
      unit: 'km',
      weeks: [
        { label: 'Base', sessions: [
          { day: 0, title: 'Rest', kind: 'rest' },
          { day: 1, title: 'Easy run', kind: 'easy', amount: 6, intensity: 'easy', note: 'Conversation pace: you could say a sentence without a gasp.' },
          { day: 2, title: 'Strength: legs and core', kind: 'strength', note: 'Squats, lunges, planks: 3 rounds of 10.' },
          { day: 3, title: 'Tempo run', kind: 'tempo', amount: 6, intensity: 'moderate', note: '1 km easy, 4 km comfortably hard, 1 km easy.' },
          { day: 5, title: 'Long run', kind: 'long', amount: 10, intensity: 'easy' },
        ] },
        { sessions: [
          { day: 1, title: 'Easy run', kind: 'easy', amount: 7, intensity: 'easy' },
          { day: 2, title: 'Strength: legs and core', kind: 'strength' },
          { day: 3, title: 'Tempo run', kind: 'tempo', amount: 7, intensity: 'moderate' },
          { day: 5, title: 'Long run', kind: 'long', amount: 11, intensity: 'easy' },
        ] },
        { label: 'Build', sessions: [
          { day: 1, title: 'Easy run', kind: 'easy', amount: 8, intensity: 'easy' },
          { day: 2, title: 'Strength: legs and core', kind: 'strength' },
          { day: 3, title: '6 × 800 m', kind: 'intervals', amount: 8, intensity: 'hard', note: '400 m jog between; aim for the same time on every one.' },
          { day: 5, title: 'Long run', kind: 'long', amount: 12, intensity: 'easy' },
        ] },
        { label: 'Recovery', note: 'A lighter week: the fitness is built while you rest.', sessions: [
          { day: 1, title: 'Easy run', kind: 'easy', amount: 6, intensity: 'easy' },
          { day: 3, title: 'Easy run', kind: 'easy', amount: 5, intensity: 'easy' },
          { day: 5, title: 'Long run', kind: 'long', amount: 9, intensity: 'easy' },
        ] },
        { label: 'Peak', sessions: [
          { day: 1, title: 'Easy run', kind: 'easy', amount: 8, intensity: 'easy' },
          { day: 2, title: 'Strength: legs and core', kind: 'strength' },
          { day: 3, title: '5 × 1 km', kind: 'intervals', amount: 9, intensity: 'hard', note: '2 minutes of jogging between.' },
          { day: 5, title: 'Long run', kind: 'long', amount: 14, intensity: 'easy' },
        ] },
        { label: 'Taper and race', sessions: [
          { day: 1, title: 'Easy run', kind: 'easy', amount: 6, intensity: 'easy' },
          { day: 3, title: 'Easy run with strides', kind: 'easy', amount: 4, intensity: 'easy', note: 'Four 20-second pick-ups at the end.' },
          { day: 5, title: 'Shakeout jog', kind: 'easy', amount: 3, intensity: 'easy' },
          { day: 6, title: '10K race', kind: 'race', amount: 10, intensity: 'hard' },
        ] },
      ],
    },
  },
  {
    id: 'macros',
    title: 'Macros and calories',
    group: 'food',
    use: 'A day’s food log against targets: calories, protein, carbs, fat and fibre as a ring and bars, meals with their items and amounts, and the totals and what is left, all added up in the card.',
    keywords: 'macros calories tracker food log diary daily intake protein carbs fat fibre targets remaining budget meals eaten today calorie counting goals',
    shape: `{
  title?: string
  date?: date
  targets?: { calories?: number, protein?: number, carbs?: number, fat?: number, fiber?: number }   // calories in kcal, the rest in grams
  meals: {
    name: string               // "Breakfast"
    time?: time
    items: {
      name: string
      amount?: string          // "150 g", "2 eggs"
      calories?: number        // worked out from the macros (4 a gram of protein and carbs, 9 of fat) when left out
      protein?: number         // grams
      carbs?: number
      fat?: number
      fiber?: number
    }[]
  }[]
}`,
    example: {
      title: 'What I ate on Tuesday',
      date: '2026-12-01',
      targets: { calories: 2100, protein: 140, carbs: 230, fat: 70, fiber: 30 },
      meals: [
        { name: 'Breakfast', time: '07:45', items: [
          { name: 'Greek yogurt, 2%', amount: '200 g', calories: 130, protein: 20, carbs: 8, fat: 0.5 },
          { name: 'Rolled oats', amount: '50 g', calories: 190, protein: 6.5, carbs: 33, fat: 3.5, fiber: 5 },
          { name: 'Blueberries', amount: '80 g', calories: 46, protein: 0.6, carbs: 11.5, fat: 0.3, fiber: 2 },
          { name: 'Coffee with milk', amount: '1 cup', calories: 30, protein: 1.5, carbs: 2.4, fat: 1.6 },
        ] },
        { name: 'Lunch', time: '13:00', items: [
          { name: 'Chicken breast, grilled', amount: '150 g', calories: 248, protein: 46, carbs: 0, fat: 5.4 },
          { name: 'Brown rice, cooked', amount: '180 g', calories: 200, protein: 4.2, carbs: 42, fat: 1.6, fiber: 2.7 },
          { name: 'Broccoli', amount: '100 g', calories: 35, protein: 2.4, carbs: 7, fat: 0.4, fiber: 3.3 },
          { name: 'Olive oil', amount: '1 tbsp', calories: 119, protein: 0, carbs: 0, fat: 13.5 },
        ] },
        { name: 'Snack', time: '16:30', items: [
          { name: 'Apple', amount: '1 medium', calories: 95, protein: 0.5, carbs: 25, fat: 0.3, fiber: 4.4 },
          { name: 'Almonds', amount: '30 g', calories: 174, protein: 6.4, carbs: 6.5, fat: 15, fiber: 3.7 },
        ] },
        { name: 'Dinner', time: '20:00', items: [
          { name: 'Salmon fillet, baked', amount: '150 g', calories: 312, protein: 30, carbs: 0, fat: 20 },
          { name: 'Roast potatoes', amount: '200 g', calories: 170, protein: 4, carbs: 37, fat: 0.3, fiber: 4 },
          { name: 'Green salad with dressing', amount: '1 bowl', calories: 90, protein: 1.5, carbs: 6, fat: 7, fiber: 2.5 },
        ] },
      ],
    },
  },
  {
    id: 'breathing',
    title: 'Breathing pacer',
    group: 'food',
    use: 'A guided breathing pacer: a circle that swells and settles through the phases (box 4-4-4-4, 4-7-8, coherent breathing or your own), with the phase, its countdown, rounds and total time; start and pause.',
    keywords: 'breathing exercise breathwork pacer box breathing 4-7-8 coherent breathing calm relax anxiety meditation inhale exhale hold guided stress sleep',
    shape: `{
  title?: string
  pattern?: "box" | "4-7-8" | "coherent"   // the one it opens on: box unless phases are given
  phases?: { label?: string, seconds: number, kind?: "in" | "hold" | "out" }[]   // your own pattern, in order: kind says if the circle grows, stays or shrinks
  rounds?: number              // how many times through: 6 unless set
  note?: md
}`,
    example: {
      title: 'Calm down in two minutes',
      pattern: 'box',
      rounds: 8,
      note: 'Sit upright with your shoulders loose and breathe through your nose. Follow the circle: it grows as you breathe in, stays while you hold, and shrinks as you breathe out.',
    },
  },
  {
    id: 'lab-results',
    title: 'Lab results',
    group: 'food',
    use: 'Blood or other test results: each marker on its reference range (low, in range, high), out-of-range ones first with what they mean, earlier results as a trend, grouped by panel.',
    keywords: 'lab results blood test bloodwork reference range cholesterol glucose hba1c thyroid tsh liver kidney cbc blood count vitamin d ferritin normal range checkup',
    shape: `{
  title?: string               // "Blood test, 12 November"
  date?: date                  // when the sample was taken
  panels?: { name: string, markers: Marker[] }[]   // blood count, lipids, liver, kidney, thyroid…
  markers?: Marker[]           // or one list, each marker with its own panel
  note?: md
}
Marker = { name: string, value: number, unit?: string, low?: number, high?: number, range?: string, criticalLow?: number, criticalHigh?: number, meaning?: md, moves?: md, earlier?: ({ date: date, value: number } | number)[], panel?: string }
// The reference range is low and high, or written as range ("4.0–5.6", "< 5.2", "> 1.0"). Whether a value is low, in range or high is worked out from the range, so give the lab's own range, not a verdict.
// criticalLow / criticalHigh are optional limits past which the bar turns urgent. meaning: what it is in plain words (and what the result suggests); moves: what raises or lowers it. earlier: oldest first.`,
    example: {
      title: 'Blood test, 12 November',
      date: '2026-11-12',
      panels: [
        { name: 'Blood count', markers: [
          { name: 'Hemoglobin', value: 12.9, unit: 'g/dL', low: 13.5, high: 17.5, meaning: 'The protein in red cells that carries oxygen. A little low can mean iron shortage, blood loss or simply a recent illness.', moves: 'Iron, B12 and folate intake, heavy periods or bleeding, altitude, hydration.', earlier: [{ date: '2025-11-10', value: 14.2 }, { date: '2026-05-08', value: 13.6 }] },
          { name: 'White blood cells', value: 6.2, unit: '×10⁹/L', low: 4.5, high: 11, earlier: [5.8, 6.9] },
          { name: 'Platelets', value: 245, unit: '×10⁹/L', low: 150, high: 450 },
        ] },
        { name: 'Lipids', markers: [
          { name: 'Total cholesterol', value: 5.6, unit: 'mmol/L', range: '< 5.2', meaning: 'All the cholesterol in the blood, good and bad together.', moves: 'Saturated fat and fibre in the diet, weight, exercise, family history.', earlier: [{ date: '2025-11-10', value: 5.9 }, { date: '2026-05-08', value: 5.7 }] },
          { name: 'LDL cholesterol', value: 3.6, unit: 'mmol/L', range: '< 3.4', meaning: 'The “bad” cholesterol that builds up in artery walls.', moves: 'Saturated fat, soluble fibre, exercise, statins.', earlier: [4.0, 3.8] },
          { name: 'HDL cholesterol', value: 1.4, unit: 'mmol/L', range: '> 1.0', meaning: 'The “good” cholesterol that carries it away. Higher is better.' },
          { name: 'Triglycerides', value: 1.1, unit: 'mmol/L', range: '< 1.7' },
        ] },
        { name: 'Thyroid', markers: [
          { name: 'TSH', value: 5.1, unit: 'mIU/L', low: 0.4, high: 4.0, meaning: 'The signal your pituitary sends to the thyroid. A raised TSH with normal T4 is often an early sign of an underactive thyroid and is usually rechecked in 6 to 8 weeks.', moves: 'Illness, some medicines, biotin supplements, time of day.', earlier: [{ date: '2025-11-10', value: 3.2 }, { date: '2026-05-08', value: 4.1 }] },
          { name: 'Free T4', value: 1.1, unit: 'ng/dL', low: 0.8, high: 1.8 },
        ] },
        { name: 'Metabolic', markers: [
          { name: 'Fasting glucose', value: 5.4, unit: 'mmol/L', low: 3.9, high: 5.6 },
          { name: 'HbA1c', value: 5.8, unit: '%', range: '< 5.7', meaning: 'Your average blood sugar over about three months. 5.7 to 6.4 % is the “prediabetes” range.', moves: 'Sugar and refined carbohydrates, weight, exercise, sleep.', earlier: [5.5, 5.6] },
          { name: 'Potassium', value: 4.2, unit: 'mmol/L', low: 3.5, high: 5.1, criticalLow: 2.8, criticalHigh: 6.2 },
          { name: 'Creatinine', value: 0.9, unit: 'mg/dL', low: 0.7, high: 1.3 },
          { name: 'ALT', value: 28, unit: 'U/L', low: 7, high: 56 },
        ] },
      ],
      note: 'Fasting for 12 hours before the sample was taken.',
    },
  },
  {
    id: 'medications',
    title: 'Medication schedule',
    group: 'food',
    use: 'Medicines with doses and times: today\'s doses to tick off, the next dose against the clock, the week as a grid, with or without food, notes, and refill dates from the supply.',
    keywords: 'medication medicine pills tablets doses schedule reminder prescription antibiotic supplements vitamins refill pharmacy course pill tracker',
    shape: `{
  title?: string
  start?: date                 // the first day of courses with no start of their own: the day the card was first opened
  medicines: Medicine[]
  note?: md
}
Medicine = { name: string, dose?: string, times: string[], food?: "with" | "without" | "either", from?: date, to?: date, days?: number, weekdays?: string[], supply?: number, supplyOn?: date, perDose?: number, purpose?: string, note?: md }
// times: "morning" | "noon" | "afternoon" | "evening" | "bedtime", or clock times ("08:00", "8 pm"): one entry for each dose of the day.
// A course is from and to (or from and days, counting the first day; without from it starts the day the card was opened); leave all out for a medicine taken for good.
// weekdays: only these days ("Mon", "Thu"), for a medicine not taken every day.
// supply: how many tablets (or doses) are left, counted on supplyOn (today unless given); perDose: how many of them each dose uses (1 unless set). The refill date is worked out from them.
// note: what not to mix it with, side effects to watch for.`,
    example: {
      title: 'My medicines',
      medicines: [
        { name: 'Amoxicillin', dose: '500 mg capsule', times: ['08:00', '14:00', '22:00'], food: 'with', days: 7, purpose: 'Chest infection', note: 'Finish the whole course even when you feel better. Do not take with alcohol.' },
        { name: 'Levothyroxine', dose: '75 mcg tablet', times: ['07:00'], food: 'without', supply: 40, purpose: 'Thyroid', note: 'Take it with water, 30 to 60 minutes before breakfast and at least 4 hours apart from calcium or iron.' },
        { name: 'Metformin', dose: '500 mg tablet', times: ['morning', 'evening'], food: 'with', supply: 56, purpose: 'Blood sugar' },
        { name: 'Vitamin D', dose: '2,000 IU', times: ['noon'], food: 'with', weekdays: ['Mon', 'Wed', 'Fri'], supply: 30, purpose: 'Supplement' },
        { name: 'Ibuprofen', dose: '200 mg', times: ['bedtime'], food: 'with', days: 3, note: 'Only if the pain is bad. Not together with other anti-inflammatory painkillers.' },
      ],
    },
  },
  {
    id: 'sleep',
    title: 'Sleep times',
    group: 'food',
    use: 'Bedtimes for a wake-up time, or wake-up times for going to sleep now or at a set time, in 90-minute sleep cycles with the hours each gives; the recommended ones marked.',
    keywords: 'sleep cycles bedtime calculator wake up time alarm nap hours of sleep go to sleep now what time should i go to bed',
    shape: `{
  title?: string
  mode?: "wake" | "now" | "at"   // wake: bedtimes for a wake-up time (the default); now: wake-up times for going to sleep now; at: for going to sleep at bed
  wake?: time                    // the time to wake up at, "06:30"
  bed?: time                     // the time you go to sleep, for mode "at"
  cycleMinutes?: number          // the length of one sleep cycle: 90 unless set
  fallAsleepMinutes?: number     // the time it takes you to fall asleep: 15 unless set
  note?: md
}`,
    example: {
      title: 'When should I sleep?',
      mode: 'wake',
      wake: '06:30',
      cycleMinutes: 90,
      fallAsleepMinutes: 15,
      note: 'Waking at the end of a cycle, in light sleep, feels easier than being woken from deep sleep. The cycle length varies from person to person (80 to 110 minutes), so adjust it if you still wake groggy.',
    },
  },
  {
    id: 'pace',
    title: 'Pace calculator',
    group: 'food',
    use: 'Any two of distance, time and pace give the third, for running (km or miles), cycling (speed) and swimming (per 100 m), with splits and predicted times for other race distances.',
    keywords: 'pace calculator running pace speed splits race predictor 5k 10k half marathon marathon finish time minutes per km per mile riegel training paces',
    shape: `{
  title?: string
  sport?: "run" | "bike" | "swim"    // run unless set
  units?: "metric" | "imperial"      // km or miles; metres or yards for swimming (metric unless set)
  distance?: number | string         // a number in that unit, or words: "10 km", "half marathon", "6.2 mi"
  time?: string                      // "50:00", "1:45:30", "25 min"
  pace?: string                      // per km or mile: "5:00"; per 100 m for swimming; the speed for cycling: "30"
  training?: { label: string, pace: string, note?: string }[]   // paces to train at ("Easy", "5:50–6:20"), in the same unit as the card opens in
  note?: md
}
// Give two of distance, time and pace: the third is worked out. Give all three and the pace is worked out from the other two.`,
    example: {
      title: 'Sub-50 10K',
      sport: 'run',
      units: 'metric',
      distance: '10 km',
      time: '49:30',
      training: [
        { label: 'Easy run', pace: '5:50–6:20', note: 'You can hold a conversation' },
        { label: 'Tempo', pace: '4:55–5:05', note: 'Comfortably hard, 20 to 30 minutes' },
        { label: 'Intervals', pace: '4:35–4:45', note: '1 km repeats with 2 minutes of jogging' },
        { label: 'Long run', pace: '5:45–6:10' },
      ],
      note: 'Predictions assume you have trained for the longer distances too: the further the race, the more they flatter an untrained runner.',
    },
  },
];
