# Playbox POS Tools

平板和电脑使用同一份脚本。支持 HTTPS 下的 Odoo 正式站、测试站、Odoo.sh 和自定义域名。POS 脚本在收银页启动，后台脚本在对应的 Odoo 应用页启动。

[下载 Odoo 域名通用完整包](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-Odoo-Universal.zip)。解压后，在油猴或暴力猴中导入里面的 `Playbox-All-Userscripts.zip`，启用后刷新 Odoo。旧版显示「配货中心 测试库专用」时，启用「配货中心 正式版」并停用旧测试副本。HR27 目录中的配置页用于把自己的盘点表绑定到指定站点。

## 正式发布脚本

整合包包含从 Tampermonkey 同步的 13 份脚本。下表列出当前发布版本。

[下载全部 13 份脚本 ZIP](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-All-Userscripts.zip) · [按需单独下载](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest)

| 脚本 | 发布版本 |
| --- | --- |
| [配货中心 正式版](./playbox-fulfillment.user.js) | 1.2.18.18 |
| [补货提醒](./playbox-replenishment.user.js) | 0.1.30 |
| [快捷调货](./playbox-transfer.user.js) | 0.2.18 |
| [优惠](./playbox-discount.user.js) | 0.2.13 |
| [仓库路线与收藏](./playbox-warehouse-routes.user.js) | 1.0.25 |
| [包装条码与单位](./playbox-packaging-barcodes.user.js) | 1.0.23 |
| [历史库存查询](./playbox-stock-history.user.js) | 1.0.29 |
| [商品与购物车](./playbox-products-cart.user.js) | 1.0.19 |
| [小票与打印](./playbox-receipt-printing.user.js) | 1.0.20 |
| [拆色与制造](./playbox-color-manufacturing.user.js) | 1.0.19 |
| [现金明细](./playbox-cash-details.user.js) | 1.0.19 |
| [界面与快捷操作](./playbox-ui-shortcuts.user.js) | 1.0.23 |
| [订单工具](./playbox-order-tools.user.js) | 1.0.20 |

在 POS 商品页，← 上一张已有订单，→ 下一张。选中商品行后，↑ 选择数量（Cant.），↓ 选择价格（Precio）。两组方向键可以在原快捷操作脚本的菜单里分别开关。

HR27 的盘点填表需要门店自己的 Google 表格和私有接收地址，单独提供配置包。可在包内离线生成原盘点脚本和 Google 接收文件。[盘点安装说明](./hr27-stocktake/README.md) · [下载 HR27 盘点配置包](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-HR27-Stocktake.zip)

## 发布版下载 · 配货、补货与调货

[下载三份脚本 ZIP](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-Inventory-Tools.zip)

| 脚本 | 版本 | 单独下载 |
| --- | --- | --- |
| 配货中心 | 1.2.18.18 | [安装配货中心](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-fulfillment.user.js) |
| 补货提醒 | 0.1.30 | [安装补货提醒](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-replenishment.user.js) |
| 快捷调货 | 0.2.18 | [安装快捷调货](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-transfer.user.js) |

配货中心支持扫描单件码和小盒码。商品搜索下拉框展开时可以直接连续扫码。收到完整条码后，脚本收起搜索结果并高亮对应商品。

## POS 优惠

[单独下载优惠脚本](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-discount.user.js) · [下载优惠和快捷调货两份脚本 ZIP](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-POS-Tools.zip)

以上下载地址始终指向最新发布版。ZIP 可直接从油猴的导入工具打开，也可以解压后逐份安装。已安装同一脚本时，选择更新已有脚本。

[查看发布记录](https://github.com/Leslia98/Playbox-POS-Tools/releases) · [优惠与调货 0.2.2 历史说明](./usage-0.2.2.txt)
