import fs from 'fs';

const src = fs.readFileSync('components/mobile/common/registerFormUi.tsx', 'utf8');
const out = src
  .replace(
    "from '../constants/mobileContentLayout'",
    "from '../mobile/constants/mobileContentLayout'",
  )
  .replace(
    "from '../../../services/ui/appAlertStore'",
    "from '../../services/ui/appAlertStore'",
  )
  .replace(
    "from '../../../services/ui/playRegistrationSound'",
    "from '../../services/ui/playRegistrationSound'",
  )
  .replace(
    "from '../modals/addressSearchPayload'",
    "from '../mobile/modals/addressSearchPayload'",
  );

for (const name of [
  'guin/GuinRegisterFormUi.tsx',
  'gujik/GujikRegisterFormUi.tsx',
  'daily/DailyRegisterFormUi.tsx',
  'alba/AlbaRegisterFormUi.tsx',
]) {
  fs.writeFileSync(`components/${name}`, out, 'utf8');
  console.log('wrote', name);
}
