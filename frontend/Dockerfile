# ---------- 构建阶段 ----------
FROM node:20-alpine AS build

WORKDIR /app
ARG VITE_APP_NAME=TaskFlow
ARG VITE_APP_TAGLINE=部门议题流转看板
ARG VITE_APP_HERO_TITLE=让需求、研发与验收在同一工作流中闭环
ARG VITE_APP_HERO_SUBTITLE=面向部门协作的议题流转、负责人追踪、里程碑进度与消息提醒平台，帮助团队沉淀过程、明确责任、提升交付可视化。
ENV VITE_APP_NAME=$VITE_APP_NAME
ENV VITE_APP_TAGLINE=$VITE_APP_TAGLINE
ENV VITE_APP_HERO_TITLE=$VITE_APP_HERO_TITLE
ENV VITE_APP_HERO_SUBTITLE=$VITE_APP_HERO_SUBTITLE

COPY package.json package-lock.json* ./
RUN npm ci --no-fund --no-audit

COPY . .
RUN npm run build

# ---------- 运行阶段 ----------
FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
