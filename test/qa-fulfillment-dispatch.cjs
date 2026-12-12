// Run with Node, Playwright and Edge. No requests reach Odoo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const file = process.argv[2] || path.join(__dirname, '..', 'playbox-fulfillment.user.js');
const source = fs.readFileSync(file, 'utf8');

// Use the actual UI and acceptance service. Stop at the first stock write.
function mountFixture() {
    installSharedFulfillmentView();
    const products = [{id: 4, display_name: 'Cable', default_code: 'CAB10', categ_id: [2, 'Cables']}];
    const moves = [{id: 11, product_id: [4, 'Cable'], product_uom_qty: 1, product_uom: [1, 'Unit']}];
    const picking = {id: 100, state: 'assigned', name: 'WH/OUT/00100'};
    const row = {kind: 'sale', key: 'sale:100', order: {id: 33, name: 'S00033', state: 'sale'}, picking};
    const operator = {deviceId: 'device', deviceType: 'desktop', picker: 'Ana', moves};
    const {tech, token} = Core.acquireLock(Core.createTech(moves), operator);
    tech.counts[11] = 1;
    tech.packingConfirmation = {revision: Core.quantityRevision(tech), baseline: Core.quantityBaseline(moves)};
    const bridge = {record: {id: 9, x_pb_order_uuid: 'test'}, target: {id: 221, state: 'assigned'},
        paid: true, posOrder: {id: 77, state: 'paid'}, nativeMoves: moves};
    const calls = [];
    const fixture = window.fixture = {
        state, calls,
        open(lang, route) {
            calls.length = 0;
            fixture.changed = false;
            const detail = structuredClone({row, tech, picking, products, moves, stock: new Map(), sharedEvents: [],
                index: Core.productCodeIndex(products, [], []), responsible: {name: operator.picker}});
            if (route === 'paid') detail.bridge = bridge;
            if (route === 'unpaid') detail.bridge = {...bridge, paid: false};
            Object.assign(state, {lang, open: true, view: 'detail', orderSource: 'sale', detail,
                session: {...operator, token}, fieldMap: {tech: 'testTech'}});
            render();
        }
    };
    const deps = nativeAcceptanceService.dependencies;
    deps.loadDetail = async () => {
        calls.push('reload');
        const current = structuredClone(state.detail);
        if (fixture.changed) current.bridge = current.bridge ? null : bridge;
        return current;
    };
    deps.assertAcceptancePayment = async (detail, target) => calls.push('check:' + target);
    deps.validationControl = async (detail, session, type) => {
        calls.push(type);
        return detail;
    };
    deps.readOne = async () => ({testTech: JSON.stringify(state.detail.tech)});
    nativeAcceptanceService.stockWriter = {
        async writeMoveQuantity(id) {
            calls.push('stock:' + id);
            throw new Error('End of stock simulation');
        },
        async validateTransfer() { calls.push('unexpected transfer'); }
    };
    fixture.open('zh', 'sale');
}

async function main() {
    const browser = await chromium.launch({channel: 'msedge', headless: true});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const url = 'https://qa.invalid/odoo/dispatch';
        await page.route('**/*', route => route.request().url() === url ? route.fulfill({
            contentType: 'text/html',
            body: '<body class="o_web_client"><script>window.odoo={define(){},__session_info__:{db:"fixture",uid:1}}</script></body>'
        }) : route.abort());
        await page.goto(url);
        assert.ok(source.includes('    boot();'));
        await page.addScriptTag({content: source.replace('    boot();', () => '(' + mountFixture.toString() + ')();')});
        const validate = page.locator('button[data-act="validate"]');
        const dialog = page.locator('dialog#pbful-prompt[open]');
        const choose = name => dialog.getByRole('button', {name, exact: true}).click();
        const open = (lang, route) => page.evaluate(args => fixture.open(...args), [lang, route]);
        async function completedCalls() {
            await page.waitForFunction(() => !fixture.state.activePrompt && !fixture.state.validationAction);
            return page.evaluate(() => fixture.calls);
        }

        assert.equal(await validate.innerText(), '选择出库方式');
        await validate.click();
        await dialog.waitFor();
        for (let i = 0; i < 15; i++) await page.keyboard.press('Enter');
        await choose('留给 POS 收款');
        assert.deepEqual(await completedCalls(), []);
        assert.equal(await page.evaluate(() => fixture.state.detail.tech.counts[11]), 1);
        await validate.click();
        await choose('无需 POS，直接出库');
        await choose('返回');
        assert.deepEqual(await completedCalls(), []);

        await open('es', 'sale');
        await validate.click();
        await choose('Salida sin POS');
        await choose('Confirmar salida');
        const direct = await completedCalls();
        assert.deepEqual(direct.filter(call => call.startsWith('stock:')), ['stock:11']);
        assert.ok(direct.includes('check:100'));
        await open('zh', 'unpaid');
        assert.equal(await validate.isDisabled(), true);
        for (const route of ['sale', 'paid']) {
            await open('zh', route);
            await validate.click();
            if (route === 'sale') await choose('无需 POS，直接出库');
            await page.evaluate(() => { fixture.changed = true; });
            await choose(route === 'sale' ? '确认直接出库' : '验收并出库');
            assert.deepEqual(await completedCalls(), ['reload']);
        }
        assert.deepEqual(errors, []);
        console.log('Edge passed: keep for POS, scanner Enter, cancel, direct dispatch, pending and changed POS links.');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
