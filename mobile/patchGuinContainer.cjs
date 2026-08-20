/* eslint-disable */
const fs = require('fs');
let content = fs.readFileSync('components/guin/GuinContainer.tsx', 'utf8');

content = content.replace(
  /import DailyJobRegisterModal from '\.\.\/mobile\/modals\/DailyJobRegisterModal';/,
  "import GuinRegisterModal from './GuinRegisterModal';"
);

content = content.replace(
  /import RecruitListingDetailSheet from '\.\.\/mobile\/sheets\/RecruitListingDetailSheet';/,
  "import GuinDetailView from './GuinDetailView';"
);

const detailSheetRegex = /<RecruitListingDetailSheet[\s\S]*?onMatch=\{\(row\) => \{[\s\S]*?setRecruitMatchPaymentCtx\(\{ job: row as GuinPostingRow \}\);\s*\}\}\s*\/>/;
content = content.replace(detailSheetRegex, `<GuinDetailView
        open={!!detailItem}
        item={detailItem}
        userName={userName}
        userRole={(userRole ?? UserRole.WORKER) as UserRole}
        authUserId={authUserId || auth?.user?.id}
        mySignupAddress={recruitMySignupAddress}
        listPageAccent={GUIN_LIST_PAGE_ACCENT}
        setCurrentView={setCurrentView}
        displayLoginName={displayLoginName}
        onOpenMenu={onOpenMenu}
        headerShellClassName={\`z-[160] \${headerShellClassName}\`}
        headerTitleClassName={headerTitleClassName}
        headerUserClassName={headerUserClassName}
        stickyTopBar={stickyDetailTopBar}
        onOpenReviews={onOpenReviews}
        onClose={() => setDetailItem(null)}
        onEdit={(row) => {
          setDetailItem(null);
          setEditing(row as GuinPostingRow);
          setShowRegister(true);
        }}
        onDelete={handleDeleteRequest}
        onMatch={(row) => {
          setDetailItem(null);
          setRecruitMatchPaymentCtx({ job: row as GuinPostingRow });
        }}
      />`);

const registerModalRegex = /<DailyJobRegisterModal[\s\S]*?mode="job"[\s\S]*?pageTitle="구인"[\s\S]*?\/>/;
content = content.replace(registerModalRegex, `<GuinRegisterModal
        isOpen={showRegister}
        onClose={() => {
          setShowRegister(false);
          setEditing(null);
        }}
        userRole={userRole ?? UserRole.EMPLOYER}
        userName={userName}
        initialData={editing}
        onRegister={handleRegisterJob}
        onDelete={handleDeleteRequest}
      />`);

fs.writeFileSync('components/guin/GuinContainer.tsx', content);
console.log('done');

