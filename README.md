# 十五老白馋馋菜谱

一个同时适配电脑和手机的菜谱网页 App。首页是菜品照片墙，支持按一级分类、二级分类和材料搜索；详情页支持编辑菜名、制作时间、材料表、材料清单、制作流程和图片。

## 技术栈

- React + Vite
- Express API
- PostgreSQL
- Docker Compose

## 本地启动

```bash
docker compose up -d --build
```

启动后访问：

- Web: http://localhost:5173
- API: http://localhost:3000
- PostgreSQL: localhost:5432

## 数据库说明

`docker-compose.yml` 会启动一个 PostgreSQL 服务，并使用命名卷 `recipe-db-data` 保存数据。

API 启动时会自动创建 `recipes` 表。如果数据库为空，会写入当前已有的示例菜品。

删除菜品不会真正删除数据库记录，只会写入 `deleted_at`，页面读取时只展示未删除菜品。

## 常用命令

```bash
docker compose ps
docker compose logs -f api
docker compose logs -f web
docker compose down
```

如果需要连数据库检查数据：

```bash
docker compose exec db psql -U recipe_user -d recipe_app
```

## 部署提醒

正式部署时建议修改数据库密码，并把 `DATABASE_URL`、`POSTGRES_PASSWORD` 等敏感配置迁移到服务器环境变量或 `.env` 文件中。
