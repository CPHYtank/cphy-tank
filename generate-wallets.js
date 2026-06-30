const { Wallet } = require('ethers');
const fs = require('fs');
const path = require('path');

const wallets = [];
for (let i = 0; i < 20; i++) {
  const wallet = Wallet.createRandom();
  wallets.push({
    index: i + 1,
    address: wallet.address,
    privateKey: wallet.privateKey,
    mnemonic: wallet.mnemonic.phrase
  });
}

const outPath = path.join(__dirname, 'test-wallets.json');
fs.writeFileSync(outPath, JSON.stringify(wallets, null, 2));
console.log(`✅ Generated ${wallets.length} test wallets`);
console.log(`📁 Saved to: ${outPath}`);
wallets.forEach(w => {
  console.log(`  ${w.index}. ${w.address}`);
});
