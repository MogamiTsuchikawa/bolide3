import { defineConfig } from "prisma/config";

// 接続先は使わない。D1 への反映は wrangler で行い、ここでは SQL の生成だけをする
export default defineConfig({ schema: "prisma/schema.prisma", datasource: { url: "file:./unused.db" } });
