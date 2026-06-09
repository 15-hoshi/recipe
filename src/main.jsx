import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const initialCategories = [
  { name: "甜点", children: ["蛋糕", "布丁", "饼干"] },
  { name: "中餐", children: ["普通菜系", "川菜", "浙江菜", "江西菜"] },
  { name: "西餐", children: ["意面", "烤肉", "沙拉"] },
  { name: "日料", children: ["寿司", "拉面", "便当"] },
];

const STORAGE_KEY = "recipe-app-state";

function getSavedState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function persistCategories(categories) {
  const savedState = getSavedState();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...savedState, categories }));
}

function mergeCategories(savedCategories) {
  if (!Array.isArray(savedCategories)) return initialCategories;
  const categoryMap = new Map();

  [...initialCategories, ...savedCategories].forEach((category) => {
    if (!category?.name) return;
    const previous = categoryMap.get(category.name);
    const children = Array.from(
      new Set([...(previous?.children || []), ...(category.children || [])]),
    );
    categoryMap.set(category.name, { name: category.name, children });
  });

  return Array.from(categoryMap.values());
}

function getFallbackTag(categoryName, categories) {
  return categories.find((category) => category.name === categoryName)?.children?.[0] || "";
}

function getRecipeSearchText(recipe) {
  return [
    recipe.name,
    recipe.time,
    recipe.category,
    recipe.tag,
    ...(recipe.ingredients || []),
    ...(recipe.steps || []).map((step) => step.text),
  ]
    .join(" ")
    .toLowerCase();
}

async function requestJson(url, options) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "数据库保存失败");
  }

  return response.json();
}

function DragScroll({ children, className = "chip-list" }) {
  const listRef = useRef(null);
  const dragRef = useRef({ active: false, x: 0, scrollLeft: 0 });

  function startDrag(event) {
    const list = listRef.current;
    if (!list) return;
    dragRef.current = {
      active: true,
      x: event.clientX,
      scrollLeft: list.scrollLeft,
    };
    list.classList.add("dragging");
  }

  function moveDrag(event) {
    const list = listRef.current;
    if (!list || !dragRef.current.active) return;
    event.preventDefault();
    const distance = event.clientX - dragRef.current.x;
    list.scrollLeft = dragRef.current.scrollLeft - distance;
  }

  function stopDrag() {
    dragRef.current.active = false;
    listRef.current?.classList.remove("dragging");
  }

  return (
    <div
      ref={listRef}
      className={className}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
      onPointerLeave={stopDrag}
    >
      {children}
    </div>
  );
}

function App() {
  const savedState = useMemo(getSavedState, []);
  const [categories, setCategories] = useState(() => mergeCategories(savedState.categories));
  const [recipes, setRecipes] = useState([]);
  const [materialAmounts, setMaterialAmounts] = useState({});
  const [activeCategory, setActiveCategory] = useState("全部");
  const [activeTag, setActiveTag] = useState("全部");
  const [search, setSearch] = useState("");
  const [selectedRecipeId, setSelectedRecipeId] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newTagName, setNewTagName] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [isManagingFilters, setIsManagingFilters] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [statusText, setStatusText] = useState("");

  const selectedRecipe = recipes.find((recipe) => recipe.id === selectedRecipeId);
  const categoryOptions = ["全部", ...categories.map((category) => category.name)];
  const currentChildren =
    activeCategory === "全部"
      ? Array.from(new Set(categories.flatMap((category) => category.children)))
      : categories.find((category) => category.name === activeCategory)?.children || [];
  const tagOptions = ["全部", ...currentChildren];

  const filteredRecipes = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return recipes.filter((recipe) => {
      const categoryMatched = activeCategory === "全部" || recipe.category === activeCategory;
      const tagMatched = activeTag === "全部" || recipe.tag === activeTag;
      const keywordMatched = !keyword || getRecipeSearchText(recipe).includes(keyword);
      return categoryMatched && tagMatched && keywordMatched;
    });
  }, [recipes, activeCategory, activeTag, search]);

  useEffect(() => {
    let ignore = false;

    async function loadRecipes() {
      setIsLoading(true);
      try {
        const [recipeData, categoryData] = await Promise.all([
          requestJson("/api/recipes"),
          requestJson("/api/categories"),
        ]);
        if (ignore) return;
        setRecipes(recipeData.recipes || []);
        setMaterialAmounts(recipeData.materialAmounts || {});
        setCategories(Array.isArray(categoryData.categories) ? categoryData.categories : initialCategories);
        setStatusText("");
      } catch (error) {
        if (!ignore) setStatusText(error.message);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    loadRecipes();
    return () => {
      ignore = true;
    };
  }, []);

  function chooseCategory(categoryName) {
    setActiveCategory(categoryName);
    setActiveTag("全部");
  }

  function addCategory() {
    const name = newCategoryName.trim();
    if (!name || categories.some((category) => category.name === name)) return;
    setCategories((current) => [...current, { name, children: ["普通菜系"] }]);
    setNewCategoryName("");
  }

  function deleteCategory(categoryName) {
    if (categoryName === "中餐") return;
    setCategories((current) => current.filter((category) => category.name !== categoryName));
    setRecipes((current) =>
      current.map((recipe) =>
        recipe.category === categoryName
          ? { ...recipe, category: "中餐", tag: getFallbackTag("中餐", categories) }
          : recipe,
      ),
    );
    if (activeCategory === categoryName) chooseCategory("全部");
  }

  function addTag() {
    const name = newTagName.trim();
    const targetCategory = activeCategory === "全部" ? "中餐" : activeCategory;
    if (!name) return;
    setCategories((current) =>
      current.map((category) => {
        if (category.name !== targetCategory || category.children.includes(name)) return category;
        return { ...category, children: [...category.children, name] };
      }),
    );
    setNewTagName("");
  }

  function deleteTag(tagName) {
    const targetCategory = activeCategory === "全部" ? null : activeCategory;
    setCategories((current) =>
      current.map((category) => {
        if (targetCategory && category.name !== targetCategory) return category;
        return {
          ...category,
          children: category.children.filter((child) => child !== tagName),
        };
      }),
    );
    setRecipes((current) =>
      current.map((recipe) => {
        const shouldReset = targetCategory
          ? recipe.category === targetCategory && recipe.tag === tagName
          : recipe.tag === tagName;
        return shouldReset ? { ...recipe, tag: getFallbackTag(recipe.category, categories) } : recipe;
      }),
    );
    if (activeTag === tagName) setActiveTag("全部");
  }

  async function saveFilters() {
    setStatusText("正在保存分类...");
    try {
      const data = await requestJson("/api/categories", {
        method: "PUT",
        body: JSON.stringify({ categories }),
      });
      const nextCategories = Array.isArray(data.categories) ? data.categories : categories;
      setCategories(nextCategories);
      persistCategories(nextCategories);
      setIsManagingFilters(false);
      setStatusText("分类已保存");
    } catch (error) {
      setStatusText(error.message);
    }
  }

  function updateSelectedRecipe(patch) {
    if (!selectedRecipe) return;
    setRecipes((current) =>
      current.map((recipe) => (recipe.id === selectedRecipe.id ? { ...recipe, ...patch } : recipe)),
    );
  }

  function updateSelectedRecipeById(recipeId, patch) {
    setRecipes((current) =>
      current.map((recipe) => (recipe.id === recipeId ? { ...recipe, ...patch } : recipe)),
    );
  }

  function updateMaterialAmount(index, value) {
    if (!selectedRecipe) return;
    setMaterialAmounts((current) => {
      const next = [...(current[selectedRecipe.id] || [])];
      next[index] = value;
      return { ...current, [selectedRecipe.id]: next };
    });
  }

  function updateIngredient(index, value) {
    if (!selectedRecipe) return;
    const ingredients = [...selectedRecipe.ingredients];
    ingredients[index] = value;
    updateSelectedRecipe({ ingredients });
  }

  function addIngredient() {
    if (!selectedRecipe) return;
    updateSelectedRecipe({ ingredients: [...selectedRecipe.ingredients, "新材料"] });
    setMaterialAmounts((current) => ({
      ...current,
      [selectedRecipe.id]: [...(current[selectedRecipe.id] || []), ""],
    }));
  }

  function updateStep(stepId, text) {
    if (!selectedRecipe) return;
    updateSelectedRecipe({
      steps: selectedRecipe.steps.map((step) => (step.id === stepId ? { ...step, text } : step)),
    });
  }

  function addStep() {
    if (!selectedRecipe) return;
    updateSelectedRecipe({
      steps: [
        ...selectedRecipe.steps,
        { id: `${selectedRecipe.id}-${Date.now()}`, text: "新的制作流程", images: [] },
      ],
    });
  }

  function deleteStep(stepId) {
    if (!selectedRecipe) return;
    updateSelectedRecipe({
      steps: selectedRecipe.steps.filter((step) => step.id !== stepId),
    });
  }

  function readFiles(files, callback) {
    Array.from(files || []).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => callback(reader.result);
      reader.readAsDataURL(file);
    });
  }

  function addRecipeImages(files) {
    if (!selectedRecipe) return;
    readFiles(files, (image) => {
      setRecipes((current) =>
        current.map((recipe) => {
          if (recipe.id !== selectedRecipe.id || recipe.images.length >= 3) return recipe;
          return { ...recipe, images: [...recipe.images, image].slice(0, 3) };
        }),
      );
    });
  }

  function deleteRecipeImage(index) {
    if (!selectedRecipe) return;
    updateSelectedRecipe({
      images: selectedRecipe.images.filter((_, imageIndex) => imageIndex !== index),
    });
  }

  function addStepImage(stepId, files) {
    if (!selectedRecipe) return;
    readFiles(files, (image) => {
      setRecipes((current) =>
        current.map((recipe) => {
          if (recipe.id !== selectedRecipe.id) return recipe;
          return {
            ...recipe,
            steps: recipe.steps.map((step) =>
              step.id === stepId ? { ...step, images: [...(step.images || []), image] } : step,
            ),
          };
        }),
      );
    });
  }

  function deleteStepImage(stepId, imageIndex) {
    if (!selectedRecipe) return;
    updateSelectedRecipe({
      steps: selectedRecipe.steps.map((step) =>
        step.id === stepId
          ? { ...step, images: step.images.filter((_, index) => index !== imageIndex) }
          : step,
      ),
    });
  }

  async function createRecipe() {
    const category = activeCategory === "全部" ? "中餐" : activeCategory;
    const tag = activeTag === "全部" ? getFallbackTag(category, categories) : activeTag;
    const draft = {
      name: "新菜品",
      time: "30分钟",
      category,
      tag,
      ingredients: ["新材料"],
      materialAmounts: [""],
      steps: [{ id: `recipe-${Date.now()}-step-1`, text: "新的制作流程", images: [] }],
      images: [],
    };

    setStatusText("正在保存新菜品...");
    try {
      const data = await requestJson("/api/recipes", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      setRecipes((current) => [data.recipe, ...current]);
      setMaterialAmounts((current) => ({
        ...current,
        [data.recipe.id]: data.materialAmounts || [""],
      }));
      setSelectedRecipeId(data.recipe.id);
      setIsEditing(true);
      setStatusText("");
    } catch (error) {
      setStatusText(error.message);
    }
  }

  async function savePage() {
    if (!selectedRecipe) return;
    setStatusText("正在保存页面...");
    try {
      const data = await requestJson(`/api/recipes/${selectedRecipe.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...selectedRecipe,
          materialAmounts: materialAmounts[selectedRecipe.id] || [],
        }),
      });
      updateSelectedRecipeById(selectedRecipe.id, data.recipe);
      setMaterialAmounts((current) => ({
        ...current,
        [selectedRecipe.id]: data.materialAmounts || [],
      }));
      setIsEditing(false);
      setStatusText("页面已保存");
    } catch (error) {
      setStatusText(error.message);
    }
  }

  async function deleteRecipe() {
    if (!selectedRecipe) return;
    const confirmed = window.confirm(`确定要删除“${selectedRecipe.name}”吗？数据库会保留删除标记。`);
    if (!confirmed) return;

    setStatusText("正在删除菜品...");
    try {
      await requestJson(`/api/recipes/${selectedRecipe.id}`, { method: "DELETE" });
      setRecipes((current) => current.filter((recipe) => recipe.id !== selectedRecipe.id));
      setMaterialAmounts((current) => {
        const next = { ...current };
        delete next[selectedRecipe.id];
        return next;
      });
      setSelectedRecipeId(null);
      setIsEditing(false);
      setStatusText("菜品已删除");
    } catch (error) {
      setStatusText(error.message);
    }
  }

  function changeRecipeCategory(categoryName) {
    updateSelectedRecipe({
      category: categoryName,
      tag: getFallbackTag(categoryName, categories),
    });
  }

  if (selectedRecipe) {
    const amounts = materialAmounts[selectedRecipe.id] || [];

    return (
      <main className="page-shell">
        <div className="detail-toolbar">
          <button
            className="back-button"
            type="button"
            onClick={() => {
              setSelectedRecipeId(null);
              setIsEditing(false);
            }}
          >
            返回菜谱主页
          </button>
          <button className="edit-button" type="button" onClick={() => setIsEditing(true)}>
            编辑
          </button>
          {isEditing && (
            <button className="danger-button" type="button" onClick={deleteRecipe}>
              删除菜品
            </button>
          )}
        </div>

        <section className="detail-layout">
          <div className="photo-manager">
            <div className="detail-photo-stage">
              {selectedRecipe.images[0] ? (
                <img className="detail-photo" src={selectedRecipe.images[0]} alt={selectedRecipe.name} />
              ) : (
                <div className="detail-photo detail-photo-empty">暂无图片</div>
              )}
              <span className="photo-count">{selectedRecipe.images.length}/3</span>
              {isEditing && selectedRecipe.images.length < 3 && (
                <label className="recipe-image-upload" title="添加图片">
                  +
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(event) => addRecipeImages(event.target.files)}
                  />
                </label>
              )}
            </div>

            {selectedRecipe.images.length > 0 && (
              <div className="recipe-image-list">
                {selectedRecipe.images.map((image, index) => (
                  <div className="recipe-image-thumb" key={image + index}>
                    <img src={image} alt={`${selectedRecipe.name}-${index + 1}`} />
                    {index === 0 && <span>首页</span>}
                    {isEditing && (
                      <button type="button" onClick={() => deleteRecipeImage(index)}>
                        x
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="detail-content">
            <section className="detail-title-row">
              <div className="editable-title-group">
                {isEditing ? (
                  <>
                    <input
                      className="title-input"
                      value={selectedRecipe.name}
                      onChange={(event) => updateSelectedRecipe({ name: event.target.value })}
                    />
                    <div className="recipe-class-editor">
                      <label>
                        <span>一级分类</span>
                        <select
                          value={selectedRecipe.category}
                          onChange={(event) => changeRecipeCategory(event.target.value)}
                        >
                          {categories.map((category) => (
                            <option key={category.name} value={category.name}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span>二级分类</span>
                        <select
                          value={selectedRecipe.tag}
                          onChange={(event) => updateSelectedRecipe({ tag: event.target.value })}
                        >
                          {(categories.find((category) => category.name === selectedRecipe.category)?.children ||
                            []).map((tag) => (
                            <option key={tag} value={tag}>
                              {tag}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </>
                ) : (
                  <>
                    <h1 className="detail-title-display">{selectedRecipe.name}</h1>
                    <p className="display-field">
                      {selectedRecipe.category} / {selectedRecipe.tag}
                    </p>
                  </>
                )}
              </div>
              {isEditing ? (
                <label className="time-editor">
                  <span>制作时间</span>
                  <input
                    value={selectedRecipe.time}
                    onChange={(event) => updateSelectedRecipe({ time: event.target.value })}
                  />
                </label>
              ) : (
                <span className="time-display">{selectedRecipe.time}</span>
              )}
            </section>

            <section className="detail-section">
              <div className="section-heading">
                <h2>材料表</h2>
                {isEditing && (
                  <button className="icon-button" type="button" onClick={addIngredient}>
                    +
                  </button>
                )}
              </div>
              <div className="ingredient-list">
                {selectedRecipe.ingredients.map((ingredient, index) =>
                  isEditing ? (
                    <input
                      className="ingredient-input"
                      key={`${selectedRecipe.id}-ingredient-${index}`}
                      value={ingredient}
                      onChange={(event) => updateIngredient(index, event.target.value)}
                    />
                  ) : (
                    <span className="ingredient-chip" key={`${selectedRecipe.id}-ingredient-${index}`}>
                      {ingredient}
                    </span>
                  ),
                )}
              </div>

              <div className="material-checklist">
                <h3>材料清单</h3>
                {selectedRecipe.ingredients.map((ingredient, index) => (
                  <div className="material-row" key={`${selectedRecipe.id}-material-${index}`}>
                    {isEditing ? (
                      <input
                        value={amounts[index] || ""}
                        placeholder="200ml"
                        onChange={(event) => updateMaterialAmount(index, event.target.value)}
                      />
                    ) : (
                      <strong>{amounts[index] || "-"}</strong>
                    )}
                    <span>{ingredient}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="detail-section">
              <h2>制作流程</h2>
              <div className="step-list">
                {selectedRecipe.steps.map((step, index) => (
                  <div className="step-item" key={step.id}>
                    <div className="step-row">
                      <strong>{index + 1}</strong>
                      {isEditing ? (
                        <textarea
                          className="step-textarea"
                          value={step.text}
                          onChange={(event) => updateStep(step.id, event.target.value)}
                        />
                      ) : (
                        <p className="step-text-display">{step.text}</p>
                      )}
                      <div className="step-actions">
                        {isEditing && (
                          <>
                            <label className="image-add-button" title="添加流程图片">
                              +
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={(event) => addStepImage(step.id, event.target.files)}
                              />
                            </label>
                            <button
                              className="step-delete-button"
                              type="button"
                              onClick={() => deleteStep(step.id)}
                            >
                              x
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {step.images?.length > 0 && (
                      <div className="step-image-list">
                        {step.images.map((image, imageIndex) => (
                          <div className="step-image-item" key={`${step.id}-${imageIndex}`}>
                            <img src={image} alt={`步骤${index + 1}-${imageIndex + 1}`} />
                            {isEditing && (
                              <button type="button" onClick={() => deleteStepImage(step.id, imageIndex)}>
                                x
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {isEditing && (
                <button className="add-step-button" type="button" onClick={addStep}>
                  + 新增制作流程
                </button>
              )}
            </section>

            {isEditing && (
              <div className="save-area">
                {statusText && <span>{statusText}</span>}
                <button className="save-button" type="button" onClick={savePage}>
                  保存页面
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <header className="home-header">
        <div>
          <h1>十五老白馋馋菜谱</h1>
        </div>
        <div className="home-tools">
          <label className="search-field">
            <input
              type="search"
              value={search}
              placeholder="搜索材料、菜名或分类，例如：鸡肉、川菜"
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <button
            className="filter-edit-button"
            type="button"
            onClick={() => setIsManagingFilters((current) => !current)}
          >
            {isManagingFilters ? "取消" : "编辑"}
          </button>
        </div>
      </header>

      <section className="filter-board">
        <div className="filter-row">
          <div className="filter-heading">
            <h2>一级分类</h2>
            {isManagingFilters && (
              <button className="icon-button" type="button" onClick={addCategory}>
                +
              </button>
            )}
          </div>
          <DragScroll>
            {categoryOptions.map((category) => (
              <span className="chip-wrap" key={category}>
                <button
                  className={`chip ${activeCategory === category ? "active" : ""}`}
                  type="button"
                  onClick={() => chooseCategory(category)}
                >
                  {category}
                </button>
                {isManagingFilters && category !== "全部" && category !== "中餐" && (
                  <button className="chip-delete" type="button" onClick={() => deleteCategory(category)}>
                    x
                  </button>
                )}
              </span>
            ))}
          </DragScroll>
          {isManagingFilters && (
            <div className="inline-editor">
              <input
                value={newCategoryName}
                placeholder="新增一级分类"
                onChange={(event) => setNewCategoryName(event.target.value)}
              />
              <button type="button" onClick={addCategory}>
                添加
              </button>
            </div>
          )}
        </div>

        <div className="filter-row">
          <div className="filter-heading">
            <h2>二级分类</h2>
            {isManagingFilters && (
              <button className="icon-button" type="button" onClick={addTag}>
                +
              </button>
            )}
          </div>
          <DragScroll>
            {tagOptions.map((tag) => (
              <span className="chip-wrap" key={tag}>
                <button
                  className={`chip ${activeTag === tag ? "active" : ""}`}
                  type="button"
                  onClick={() => setActiveTag(tag)}
                >
                  {tag}
                </button>
                {isManagingFilters && tag !== "全部" && (
                  <button className="chip-delete" type="button" onClick={() => deleteTag(tag)}>
                    x
                  </button>
                )}
              </span>
            ))}
          </DragScroll>
          {isManagingFilters && (
            <div className="inline-editor">
              <input
                value={newTagName}
                placeholder={activeCategory === "全部" ? "新增到中餐" : `新增到${activeCategory}`}
                onChange={(event) => setNewTagName(event.target.value)}
              />
              <button type="button" onClick={addTag}>
                添加
              </button>
            </div>
          )}
        </div>
      </section>

      {isManagingFilters && (
        <div className="home-save-area">
          {statusText && <span>{statusText}</span>}
          <button className="save-button" type="button" onClick={saveFilters}>
            保存分类
          </button>
        </div>
      )}

      {statusText && !isManagingFilters && <p className="home-header display-field">{statusText}</p>}

      <section className="photo-grid" aria-label="菜品照片墙">
        {isManagingFilters && (
          <button className="add-recipe-card" type="button" onClick={createRecipe}>
            <span>+</span>
            <strong>新增菜品</strong>
          </button>
        )}

        {isLoading ? (
          <div className="recipe-card-placeholder">正在读取数据库</div>
        ) : (
          filteredRecipes.map((recipe) => (
            <button
              className="recipe-card"
              type="button"
              key={recipe.id}
              onClick={() => {
                setSelectedRecipeId(recipe.id);
                setIsEditing(false);
              }}
            >
              {recipe.images[0] ? (
                <img src={recipe.images[0]} alt={recipe.name} />
              ) : (
                <div className="recipe-card-placeholder">暂无图片</div>
              )}
              <div className="recipe-meta">
                <h2 className="recipe-name">{recipe.name}</h2>
                <span className="recipe-time">{recipe.time}</span>
              </div>
            </button>
          ))
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
