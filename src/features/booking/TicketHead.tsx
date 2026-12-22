import { Wordmark } from '@/shared/components/Wordmark';
import { useLang } from '@/shared/i18n/LangContext';

export function TicketHead({ id }: { id?: string }) {
  const { t } = useLang();
  return (
    <div className="wz-head">
      <Wordmark size="sm" inverse />
      <p id={id}>{t('wzYourAppt')}</p>
    </div>
  );
}
