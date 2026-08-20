const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'components', 'daily', 'DailyRegisterModal.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// The goal is to clean up DailyRegisterModal.tsx and keep ONLY the '일당' specific logic.
// We will replace boolean constants
content = content.replace(/const isErrandPage = .*?;/g, 'const isErrandPage = false;');
content = content.replace(/const isClosureProductPage = .*?;/g, 'const isClosureProductPage = false;');
content = content.replace(/const isStoreTransferPage = .*?;/g, 'const isStoreTransferPage = false;');
content = content.replace(/const isAlbaPage = .*?;/g, 'const isAlbaPage = false;');
content = content.replace(/const isDailyPage = .*?;/g, 'const isDailyPage = true;');

// 1. Remove [부동산/점포임대] / [폐업제품] 회원정보 상단 표시 블록
// Matches from: {myInfo && (isStoreTransferPage || isClosureProductPage) ? (
// To: ) : myInfo && mode === 'job' && !isWorker ? (
const storeInfoRegex = /\{\s*\/\*\s*\[부동산\/점포임대\] 로그인된 회원 정보 상단 표시\s*\*\/\s*\}([\s\S]*?)\)\s*:\s*myInfo\s*&&\s*mode\s*===\s*'job'\s*&&\s*!isWorker\s*\?\s*\(/;
content = content.replace(storeInfoRegex, 'myInfo && mode === \'job\' && !isWorker ? (');

// 2. Remove isErrandPage employer form block
// Matches from: isErrandPage ? (
// To: ) : !isStoreTransferPage && !isClosureProductPage ? (
const errandEmployerFormRegex = /isErrandPage\s*\?\s*\(([\s\S]*?)\)\s*:\s*!isStoreTransferPage\s*&&\s*!isClosureProductPage\s*\?\s*\(/;
content = content.replace(errandEmployerFormRegex, '{/* isEmployerMode general form */\n            ');

// 3. Remove validation blocks in useMemo
const isStoreTransferValidationRegex = /if\s*\(isClosureProductPage\)\s*\{([\s\S]*?)\}\s*if\s*\(isStoreTransferPage\)\s*\{([\s\S]*?)\}\s*if\s*\(isErrandPage\)\s*\{([\s\S]*?)\}/;
content = content.replace(isStoreTransferValidationRegex, '');

// 4. Remove errand validation at submit
const errandSubmitValidation = /if\s*\(isErrandPage\)\s*\{([\s\S]*?)return;\s*\}/g;
content = content.replace(errandSubmitValidation, '');

fs.writeFileSync(filePath, content, 'utf8');
console.log('Cleanup script executed.');
