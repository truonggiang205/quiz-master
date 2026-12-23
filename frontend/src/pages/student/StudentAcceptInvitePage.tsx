import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { StudentService } from '../../services/student.service';
import type { StudentInvite } from '../../types/student';
import { CheckCircle, XCircle, Loader2, UserCheck } from 'lucide-react';

export const StudentAcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const teacherId = searchParams.get('t');
  const profileId = searchParams.get('s') || undefined;
  const invite = useMemo(() => (teacherId ? { teacherId, profileId } : null), [teacherId, profileId]);

  const [status, setStatus] = useState<'loading' | 'confirm' | 'success' | 'error'>(invite ? 'loading' : 'error');
  const [details, setDetails] = useState<StudentInvite | null>(null);
  const [message, setMessage] = useState(invite ? '' : 'Đường dẫn không hợp lệ.');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!invite) return;
    let isCurrent = true;
    StudentService.getInvite(invite)
      .then((data) => {
        if (!isCurrent) return;
        setDetails(data);
        setStatus('confirm');
      })
      .catch((error: any) => {
        if (!isCurrent) return;
        setMessage(error.response?.data?.message || 'Không tải được lời mời. Vui lòng thử lại.');
        setStatus('error');
      });
    return () => {
      isCurrent = false;
    };
  }, [invite]);

  const respond = async (accept: boolean) => {
    if (!invite || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (accept) {
        await StudentService.acceptInvite(invite);
        setMessage(`Bạn đã là học sinh của giáo viên ${details?.teacherName}.`);
      } else {
        await StudentService.declineInvite(invite);
        setMessage('Bạn đã từ chối. Tài khoản của bạn không thay đổi.');
      }
      setStatus('success');
    } catch (error: any) {
      setMessage(error.response?.data?.message || 'Không gửi được câu trả lời. Vui lòng thử lại.');
      setStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-md w-full shadow-xl border border-slate-100 dark:border-slate-800 text-center">
        {status === 'loading' && (
          <>
            <Loader2 className="w-16 h-16 text-sky-500 animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Đang tải lời mời...</h2>
          </>
        )}

        {status === 'confirm' && details && (
          <>
            <div className="w-20 h-20 bg-sky-50 dark:bg-sky-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <UserCheck className="w-10 h-10 text-sky-500" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-2">
              {details.profileName ? 'Yêu cầu liên kết tài khoản' : 'Lời mời học'}
            </h2>
            <p className="text-slate-600 dark:text-slate-400 mb-2">
              {details.profileName
                ? `Giáo viên ${details.teacherName} muốn liên kết tài khoản của bạn với hồ sơ học sinh "${details.profileName}".`
                : `Giáo viên ${details.teacherName} mời bạn vào danh sách học sinh.`}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
              Nếu đồng ý, giáo viên sẽ thấy tên và email của bạn, đồng thời có thể giao bài và xếp lịch học cho bạn. Hãy từ chối nếu bạn không quen giáo viên này.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => respond(false)}
                disabled={isSubmitting}
                className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-6 py-2.5 rounded-xl transition-colors font-medium disabled:opacity-50"
              >
                Từ chối
              </button>
              <button
                onClick={() => respond(true)}
                disabled={isSubmitting}
                className="flex-1 bg-sky-600 hover:bg-sky-700 text-white px-6 py-2.5 rounded-xl transition-colors font-medium disabled:opacity-50"
              >
                Đồng ý
              </button>
            </div>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-20 h-20 bg-emerald-50 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-10 h-10 text-emerald-500" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Đã ghi nhận</h2>
            <p className="text-slate-600 dark:text-slate-400 mb-6">{message}</p>
            <button
              onClick={() => navigate('/student/dashboard')}
              className="bg-sky-600 hover:bg-sky-700 text-white px-6 py-2.5 rounded-xl transition-colors font-medium w-full"
            >
              Về Bàn học tập
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-20 h-20 bg-red-50 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <XCircle className="w-10 h-10 text-red-500" />
            </div>
            <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Không thực hiện được</h2>
            <p className="text-slate-600 dark:text-slate-400 mb-6">{message}</p>
            <button
              onClick={() => navigate('/student/dashboard')}
              className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-6 py-2.5 rounded-xl transition-colors font-medium w-full"
            >
              Quay lại Bàn học tập
            </button>
          </>
        )}
      </div>
    </div>
  );
};
