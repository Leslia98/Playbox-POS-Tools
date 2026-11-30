# Playbox POS Tools

平板和电脑使用同一份油猴脚本。在 Tampermonkey 中导入需要的脚本，刷新 Odoo 页面即可使用。

## 正式发布脚本

整合包包含从 Tampermonkey 同步的 13 份脚本。下表列出当前发布版本。

[下载全部 13 份脚本 ZIP](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-All-Userscripts.zip) · [按需单独下载](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest)

| 脚本 | 发布版本 |
| --- | --- |
| [配货中心 正式版](./playbox-fulfillment.user.js) | 1.2.18.17 |
| [补货提醒](./playbox-replenishment.user.js) | 0.1.29 |
| [快捷调货](./playbox-transfer.user.js) | 0.2.17 |
| [优惠](./playbox-discount.user.js) | 0.2.12 |
| [仓库路线与收藏](./playbox-warehouse-routes.user.js) | 1.0.24 |
| [包装条码与单位](./playbox-packaging-barcodes.user.js) | 1.0.22 |
| [历史库存查询](./playbox-stock-history.user.js) | 1.0.28 |
| [商品与购物车](./playbox-products-cart.user.js) | 1.0.18 |
| [小票与打印](./playbox-receipt-printing.user.js) | 1.0.19 |
| [拆色与制造](./playbox-color-manufacturing.user.js) | 1.0.18 |
| [现金明细](./playbox-cash-details.user.js) | 1.0.18 |
| [界面与快捷操作](./playbox-ui-shortcuts.user.js) | 1.0.22 |
| [订单工具](./playbox-order-tools.user.js) | 1.0.19 |

在 POS 商品页，← 上一张已有订单，→ 下一张。选中商品行后，↑ 选择数量（Cant.），↓ 选择价格（Precio）。两组方向键可以在原快捷操作脚本的菜单里分别开关。

HR27 的盘点填表需要门店自己的 Google 表格和私有接收地址，单独提供配置包。可在包内离线生成原盘点脚本和 Google 接收文件。[盘点安装说明](./hr27-stocktake/README.md) · [下载 HR27 盘点配置包](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-HR27-Stocktake.zip)

## 发布版下载 · 配货、补货与调货

[下载三份脚本 ZIP](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-Inventory-Tools.zip)

| 脚本 | 版本 | 单独下载 |
| --- | --- | --- |
| 配货中心 | 1.2.18.17 | [安装配货中心](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-fulfillment.user.js) |
| 补货提醒 | 0.1.29 | [安装补货提醒](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-replenishment.user.js) |
| 快捷调货 | 0.2.17 | [安装快捷调货](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-transfer.user.js) |

配货中心支持扫描单件码和小盒码。商品搜索下拉框展开时可以直接连续扫码。收到完整条码后，脚本收起搜索结果并高亮对应商品。

## POS 优惠

[单独下载优惠脚本](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/playbox-discount.user.js) · [下载优惠和快捷调货两份脚本 ZIP](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-POS-Tools.zip)

以上下载地址始终指向最新发布版。ZIP 可直接从油猴的导入工具打开，也可以解压后逐份安装。已安装同一脚本时，选择更新已有脚本。

[查看发布记录](https://github.com/Leslia98/Playbox-POS-Tools/releases) · [优惠与调货 0.2.2 历史说明](./usage-0.2.2.txt)
