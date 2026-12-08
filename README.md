# Playbox Odoo 脚本

[下载 14 份脚本直接导入包](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-All-Userscripts.zip) · [下载含盘点配置工具的完整包](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-Odoo-Universal.zip)

在油猴或暴力猴导入第一份 ZIP，启用需要的脚本，再刷新 Odoo。支持 HTTPS 下的正式站、测试站、Odoo.sh 和自定义域名。完整包请先解压，再导入里面的脚本包。

脚本管理器按浏览器语言显示中文或西语名称，包内文件名使用中文。更新会沿用原脚本和设置。旧「配货中心 测试库专用」是独立副本，使用正式版时请停用它，再启用「配货｜订单扫码配货」。

| 脚本与用途 | 原名称 | 版本 |
| --- | --- | --- |
| [配货｜订单扫码配货](./playbox-fulfillment.user.js) | 配货中心 正式版 | 1.2.18.20 |
| [补货｜缺货提醒与货源](./playbox-replenishment.user.js) | 补货提醒 | 0.1.31 |
| [调货｜创建内部调拨单](./playbox-transfer.user.js) | 快捷调货 | 0.2.19 |
| [调货｜仓库路线与收藏](./playbox-warehouse-routes.user.js) | 仓库路线与收藏 | 1.0.26 |
| [库存｜按日期查历史库存](./playbox-stock-history.user.js) | 历史库存查询、挂单补数量 | 1.0.32 |
| [库存｜按颜色拆分制造单](./playbox-color-manufacturing.user.js) | 拆色与制造 | 1.0.20 |
| [收银｜商品百分比折扣](./playbox-discount.user.js) | 优惠 | 0.2.14 |
| [收银｜小盒码与包装换算](./playbox-packaging-barcodes.user.js) | 包装条码与单位 | 1.0.24 |
| [收银｜购物车分组与商品库存](./playbox-products-cart.user.js) | 商品与购物车 | 1.0.20 |
| [收银｜小票与确认单打印](./playbox-receipt-printing.user.js) | 小票与打印 | 1.0.21 |
| [收银｜现金存入与支出明细](./playbox-cash-details.user.js) | 现金明细 | 1.0.20 |
| [收银｜切单与付款快捷键](./playbox-ui-shortcuts.user.js) | 界面与快捷操作 | 1.0.24 |
| [收银｜订单同步到后台、复制与退款](./playbox-order-tools.user.js) | 订单工具 | 1.0.25 |
| [盘点｜HR27 实盘同步到表格](./playbox-hr27-stocktake.user.js) | HR27 盘点实时填表 | 1.0.3 |

HR27 盘点在每个站点单独绑定表格。首次为一个站点配置时，请打开完整包里的 HR27 配置工具。只有已绑定的正式站会写入指定的表格，另设的测试站只预览。[HR27 配置和旧版升级说明](./hr27-stocktake/README.md)

在「实物库存」或「移动分析」点「挂单补数量」，选来源库位，勾选已整行拿走的商品。也可点「全部填入」，核对预览后确认。数量会填回原交货单或内部调拨单，由操作员在原单验证。当前支持 Playbox 的 9 个来源库位。已装 1.0.32 测试站专用包的浏览器，请用正式脚本或正式整合包覆盖安装一次，以启用跨域名使用和正式版更新。

按需下载也可选择[配货、补货和内部调拨三件包](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-Inventory-Tools.zip)、[百分比折扣和内部调拨两件包](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-POS-Tools.zip)或[独立 HR27 配置工具](https://github.com/Leslia98/Playbox-POS-Tools/releases/latest/download/Playbox-HR27-Stocktake.zip)。

在 POS 商品页按 F11，可以把当前购物车同步为后台报价单，再在原购物车收款。新建或覆盖报价单时使用当前门店的仓库。已选客户时沿用该客户，未选时使用当前数据库的客户编号 53（Playbox 的 MAYOREO）。订单工具也支持复制已付款订单和整单退款。

配货支持单件码和小盒码。POS 商品页可用 ← → 切换已有订单，选中商品后用 ↑ ↓ 切换数量（Cant.）和价格（Precio）。

[所有发布记录](https://github.com/Leslia98/Playbox-POS-Tools/releases) · [优惠和调货的历史说明](./usage-0.2.2.txt)
