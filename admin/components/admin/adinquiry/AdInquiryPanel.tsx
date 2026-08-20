import React from 'react';
import AdminMultiChatPanel from '../multichat/AdminMultiChatPanel';

type Props = {
  open: boolean;
  onClose: () => void;
  onUnreadChange?: (n: number) => void;
};

const AdInquiryPanel: React.FC<Props> = ({ open, onClose, onUnreadChange }) => {
  return <AdminMultiChatPanel open={open} onClose={onClose} onUnreadChange={onUnreadChange} mode="ad_inquiry" />;
};

export default AdInquiryPanel;

