# LocalBox Tools — 程序化 SEO 实用小工具站（零服务器成本版）

## 项目特点
- **18 个真能用的纯浏览器实用工具**：图片格式转换/压缩/缩放（WebP/PNG/JPG/SVG）、JSON/CSV 互转与格式化、Base64/URL 编解码、Unix 时间戳、UUID/强密码生成、字数统计、大小写转换、文本对比、HEX/RGB/HSL 颜色转换。
- **0 服务器运行成本**：纯静态站点，上传即永久免费托管在 Cloudflare Pages / Vercel。
- **自带 SEO 与 AdSense 审核底座**：每个工具页独立 URL、Canonical、Meta、JSON-LD（`WebApplication` + `FAQPage`）、内链互推、`sitemap.xml`、`robots.txt`、`ads.txt`，以及 AdSense 必查的 `About` 与 `Privacy Policy` 页面。

## 3 步上线变现（全程约 15 分钟，之后基本零维护）
1. **免费部署上线（3 分钟）**：
   - 打开 https://dash.cloudflare.com → `Workers & Pages` → `Create` → `Pages` → `Direct Upload`；
   - 直接把本项目的 `dist/` 文件夹拖进去，立刻获得一个全球 CDN 免费网站。
2. **绑定独立域名并提交收录（5 分钟）**：
   - 买 1 个便宜域名（约 60～80 元/年，推荐 Cloudflare Registrar 或 Porkbun）绑到刚才的 Pages 项目；
   - 把你的真实域名填进 `site_config.json` 的 `domain` 字段，重新运行 `python build.py` 并重新拖一次 `dist/`；
   - 去 Google Search Console 提交 `https://你的域名/sitemap.xml`。
3. **接入 Google AdSense 自动广告变现**：
   - 网站上线并被收录后，去 https://adsense.google.com 提交审核；
   - 审核通过后把 `ca-pub-xxxxxxxxxxxxxxxx` 填进 `site_config.json` 的 `adsense_pub_id`，运行 `python build.py` 即可自动给全站所有页面和 `ads.txt` 挂上广告。

## 如何低成本扩量到 100+ 工具页
只需往 `tools_catalog.json` 追加长尾工具配置并执行 `python build.py`，全站页面与 `sitemap.xml` 会自动重新生成。
