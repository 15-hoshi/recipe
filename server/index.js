import cors from "cors";
import express from "express";
import pg from "pg";

const { Pool } = pg;

const port = Number(process.env.PORT || 3000);
const databaseUrl =
  process.env.DATABASE_URL ||
  "postgres://recipe_user:recipe_password@localhost:5432/recipe_app";

const pool = new Pool({ connectionString: databaseUrl });
const app = express();

app.use(cors());
app.use(express.json({ limit: "25mb" }));

const seedRecipes = [
  {
    id: 1,
    name: "番茄炒蛋",
    time: "15分钟",
    category: "中餐",
    tag: "浙江菜",
    ingredients: ["番茄", "鸡蛋", "盐", "葱花"],
    materialAmounts: ["2个", "3个", "少许", "1根"],
    steps: [
      { id: "recipe-1-step-1", text: "番茄切块，鸡蛋打散备用。", images: [] },
      { id: "recipe-1-step-2", text: "热锅倒油，先炒鸡蛋成块后盛出。", images: [] },
      { id: "recipe-1-step-3", text: "下番茄炒出汁，倒回鸡蛋，调味后出锅。", images: [] },
    ],
    images: [
      "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=900&q=80",
    ],
    sortOrder: 400,
  },
  {
    id: 3,
    name: "烤鸡蔬菜盘",
    time: "1小时",
    category: "西餐",
    tag: "烤肉",
    ingredients: ["鸡肉", "土豆", "胡萝卜", "黑胡椒"],
    materialAmounts: ["500g", "2个", "1根", "少许"],
    steps: [
      { id: "recipe-3-step-1", text: "鸡肉和蔬菜用调味料腌制。", images: [] },
      { id: "recipe-3-step-2", text: "放入烤盘，烤至表面金黄。", images: [] },
    ],
    images: [
      "https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=900&q=80",
    ],
    sortOrder: 300,
  },
  {
    id: 5,
    name: "川味小炒",
    time: "35分钟",
    category: "中餐",
    tag: "川菜",
    ingredients: ["牛肉", "青椒", "花椒", "豆瓣酱"],
    materialAmounts: ["250g", "2个", "少许", "1勺"],
    steps: [
      { id: "recipe-5-step-1", text: "牛肉切片腌制。", images: [] },
      { id: "recipe-5-step-2", text: "爆香花椒和豆瓣酱。", images: [] },
      { id: "recipe-5-step-3", text: "加入牛肉和青椒快速翻炒。", images: [] },
    ],
    images: [
      "https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=900&q=80",
    ],
    sortOrder: 200,
  },
  {
    id: 7,
    name: "江西小炒肉",
    time: "40分钟",
    category: "中餐",
    tag: "江西菜",
    ingredients: ["猪肉", "辣椒", "蒜苗", "生抽"],
    materialAmounts: ["300g", "4个", "2根", "1勺"],
    steps: [
      { id: "recipe-7-step-1", text: "猪肉切片，辣椒和蒜苗切段。", images: [] },
      { id: "recipe-7-step-2", text: "先煸炒猪肉，再加入辣椒和蒜苗。", images: [] },
    ],
    images: [
      "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80",
    ],
    sortOrder: 100,
  },
];

const seedCategories = [
  { name: "甜点", children: ["蛋糕", "布丁", "饼干"] },
  { name: "中餐", children: ["普通菜系", "川菜", "浙江菜", "江西菜"] },
  { name: "西餐", children: ["意面", "烤肉", "沙拉"] },
  { name: "日料", children: ["寿司", "拉面", "便当"] },
];

function recipeRowToClient(row) {
  return {
    id: Number(row.id),
    name: row.name,
    time: row.time,
    category: row.category,
    tag: row.tag,
    ingredients: row.ingredients || [],
    steps: row.steps || [],
    images: row.images || [],
  };
}

function normalizeRecipe(body) {
  return {
    id: body.id ? Number(body.id) : Date.now(),
    name: String(body.name || "新菜品"),
    time: String(body.time || "30分钟"),
    category: String(body.category || "中餐"),
    tag: String(body.tag || "普通菜系"),
    ingredients: Array.isArray(body.ingredients) ? body.ingredients : [],
    materialAmounts: Array.isArray(body.materialAmounts) ? body.materialAmounts : [],
    steps: Array.isArray(body.steps) ? body.steps : [],
    images: Array.isArray(body.images) ? body.images : [],
    sortOrder: body.sortOrder ? Number(body.sortOrder) : Date.now(),
  };
}

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS recipes (
      id BIGINT PRIMARY KEY,
      name TEXT NOT NULL,
      time TEXT NOT NULL,
      category TEXT NOT NULL,
      tag TEXT NOT NULL,
      ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
      material_amounts JSONB NOT NULL DEFAULT '[]'::jsonb,
      steps JSONB NOT NULL DEFAULT '[]'::jsonb,
      images JSONB NOT NULL DEFAULT '[]'::jsonb,
      sort_order BIGINT NOT NULL DEFAULT 0,
      deleted_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(
    `
      INSERT INTO app_settings (key, value)
      VALUES ('categories', $1::jsonb)
      ON CONFLICT (key) DO NOTHING
    `,
    [JSON.stringify(seedCategories)],
  );

  const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM recipes");
  if (rows[0].count > 0) return;

  for (const recipe of seedRecipes) {
    await upsertRecipe(recipe);
  }
}

async function upsertRecipe(recipeInput) {
  const recipe = normalizeRecipe(recipeInput);
  const { rows } = await pool.query(
    `
      INSERT INTO recipes (
        id, name, time, category, tag, ingredients, material_amounts,
        steps, images, sort_order, deleted_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10, NULL, NOW())
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        time = EXCLUDED.time,
        category = EXCLUDED.category,
        tag = EXCLUDED.tag,
        ingredients = EXCLUDED.ingredients,
        material_amounts = EXCLUDED.material_amounts,
        steps = EXCLUDED.steps,
        images = EXCLUDED.images,
        sort_order = EXCLUDED.sort_order,
        deleted_at = NULL,
        updated_at = NOW()
      RETURNING *
    `,
    [
      recipe.id,
      recipe.name,
      recipe.time,
      recipe.category,
      recipe.tag,
      JSON.stringify(recipe.ingredients),
      JSON.stringify(recipe.materialAmounts),
      JSON.stringify(recipe.steps),
      JSON.stringify(recipe.images),
      recipe.sortOrder,
    ],
  );

  return rows[0];
}

app.get("/api/health", async (_request, response) => {
  await pool.query("SELECT 1");
  response.json({ ok: true });
});

app.get("/api/categories", async (_request, response) => {
  const { rows } = await pool.query("SELECT value FROM app_settings WHERE key = 'categories'");
  response.json({ categories: rows[0]?.value || seedCategories });
});

app.put("/api/categories", async (request, response) => {
  const categories = Array.isArray(request.body.categories) ? request.body.categories : seedCategories;
  const { rows } = await pool.query(
    `
      INSERT INTO app_settings (key, value, updated_at)
      VALUES ('categories', $1::jsonb, NOW())
      ON CONFLICT (key) DO UPDATE SET
        value = EXCLUDED.value,
        updated_at = NOW()
      RETURNING value
    `,
    [JSON.stringify(categories)],
  );

  response.json({ categories: rows[0].value });
});

app.get("/api/recipes", async (_request, response) => {
  const { rows } = await pool.query(`
    SELECT *
    FROM recipes
    WHERE deleted_at IS NULL
    ORDER BY sort_order DESC, created_at DESC, id DESC
  `);

  const materialAmounts = {};
  const recipes = rows.map((row) => {
    materialAmounts[row.id] = row.material_amounts || [];
    return recipeRowToClient(row);
  });

  response.json({ recipes, materialAmounts });
});

app.post("/api/recipes", async (request, response) => {
  const row = await upsertRecipe(request.body);
  response.status(201).json({
    recipe: recipeRowToClient(row),
    materialAmounts: row.material_amounts || [],
  });
});

app.put("/api/recipes/:id", async (request, response) => {
  const row = await upsertRecipe({ ...request.body, id: request.params.id });
  response.json({
    recipe: recipeRowToClient(row),
    materialAmounts: row.material_amounts || [],
  });
});

app.delete("/api/recipes/:id", async (request, response) => {
  const { rowCount } = await pool.query(
    "UPDATE recipes SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL",
    [request.params.id],
  );

  response.json({ ok: true, deleted: rowCount > 0 });
});

app.use((error, _request, response, _next) => {
  console.error(error);
  response.status(500).json({ error: "服务器保存失败，请稍后重试。" });
});

initDatabase()
  .then(() => {
    app.listen(port, "0.0.0.0", () => {
      console.log(`Recipe API listening on ${port}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize database", error);
    process.exit(1);
  });
