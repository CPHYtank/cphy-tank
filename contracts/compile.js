const fs = require('fs');
const path = require('path');
const solc = require('solc');

const CONTRACT_DIR = __dirname;
const NODE_MODULES = path.join(__dirname, '..', 'node_modules');

function findImports(importPath) {
  // Resolve OpenZeppelin imports
  if (importPath.startsWith('@openzeppelin/')) {
    const fullPath = path.join(NODE_MODULES, importPath);
    if (fs.existsSync(fullPath)) {
      return { contents: fs.readFileSync(fullPath, 'utf8') };
    }
  }
  // Local imports
  const localPath = path.join(CONTRACT_DIR, importPath);
  if (fs.existsSync(localPath)) {
    return { contents: fs.readFileSync(localPath, 'utf8') };
  }
  return { error: `File not found: ${importPath}` };
}

const source = fs.readFileSync(path.join(CONTRACT_DIR, 'TestCPHY.sol'), 'utf8');

const input = {
  language: 'Solidity',
  sources: {
    'TestCPHY.sol': {
      content: source
    }
  },
  settings: {
    outputSelection: {
      '*': {
        '*': ['abi', 'evm.bytecode.object']
      }
    }
  }
};

console.log('Compiling TestCPHY.sol...');
const output = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));

if (output.errors) {
  const hasErrors = output.errors.some(e => e.severity === 'error');
  output.errors.forEach(err => {
    console.log(`${err.severity}: ${err.message}`);
  });
  if (hasErrors) {
    console.error('❌ Compilation failed');
    process.exit(1);
  }
}

const contractName = 'TestCPHY';
const contract = output.contracts['TestCPHY.sol'][contractName];

if (!contract) {
  console.error('❌ Contract not found in output');
  process.exit(1);
}

// Save ABI
fs.writeFileSync(
  path.join(CONTRACT_DIR, `${contractName}.abi`),
  JSON.stringify(contract.abi, null, 2)
);

// Save bytecode
fs.writeFileSync(
  path.join(CONTRACT_DIR, `${contractName}.bin`),
  contract.evm.bytecode.object
);

console.log('✅ Compilation successful');
console.log(`   ABI: ${contractName}.abi`);
console.log(`   Bytecode: ${contractName}.bin`);
console.log(`   Size: ${contract.evm.bytecode.object.length / 2} bytes`);
