// Company Settings → AI features: whether AI may read employees' identity papers. Asked for apart from the AI switch (H6).
import { useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { pathWords } from "../../shortpaths/ShortPathDialog";
import { apiError } from "../../utils/apiError";
import { askConfirm } from "../../Services/dialogs";

// Its own Arabic (the shared dictionary is edited by other work at the same time)
const td = pathWords({
  "Also let AI read employee documents (passports, IDs, visas)": "السماح للذكاء الاصطناعي أيضًا بقراءة مستندات الموظفين (جوازات السفر والهويات والتأشيرات)",
  "Needed for HR's rule that verifies documents (Documents → Verify by rule). Once HR switches that rule on or to Try, scans of the documents it covers are sent to Anthropic. Nothing is sent before that.":
    "مطلوب لقاعدة الموارد البشرية التي توثّق المستندات (المستندات ← التوثيق بقاعدة). عندما تشغّل الموارد البشرية القاعدة أو تحوّلها إلى تجربة، تُرسل إلى Anthropic نسخ المستندات التي تشملها. ولا يُرسل شيء قبل ذلك.",
  "Let AI read employee documents? Scans of passports, IDs and visas hold personal details and will be sent to Anthropic, outside your servers, once HR uses the rule. Check that your company may do this. You can stop it at any time.":
    "السماح للذكاء الاصطناعي بقراءة مستندات الموظفين؟ تحتوي نسخ جوازات السفر والهويات والتأشيرات على بيانات شخصية، وسترسل إلى Anthropic خارج خوادمك عندما تستخدم الموارد البشرية القاعدة. تأكد من أنه يجوز لشركتك ذلك. يمكنك إيقافه في أي وقت.",
  "AI may read employee documents.": "يجوز للذكاء الاصطناعي قراءة مستندات الموظفين.",
  "AI no longer reads employee documents.": "لم يعد الذكاء الاصطناعي يقرأ مستندات الموظفين.",
  "Could not change the AI setting.": "تعذّر تغيير إعداد الذكاء الاصطناعي.",
});

export default function EmployeeDocumentsAi<T>({ allowed, editable, onChanged }: { allowed: boolean; editable: boolean; onChanged: (status: T) => void }) {
  const [saving, setSaving] = useState(false);
  const change = async (next: boolean) => {
    if (next && !await askConfirm(td("Let AI read employee documents? Scans of passports, IDs and visas hold personal details and will be sent to Anthropic, outside your servers, once HR uses the rule. Check that your company may do this. You can stop it at any time."))) return;
    setSaving(true);
    try {
      const { data } = await axios.put<T>("/v1/api/user/company/ai/employee-documents", { allowed: next });
      onChanged(data);
      ToasterService.success(td(next ? "AI may read employee documents." : "AI no longer reads employee documents."));
    } catch (err) {
      ToasterService.error(apiError(err, td("Could not change the AI setting.")));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="mt-3">
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
        <input type="checkbox" className="mt-1" checked={allowed} disabled={!editable || saving} onChange={(e) => void change(e.target.checked)} />
        <span>{td("Also let AI read employee documents (passports, IDs, visas)")}</span>
      </label>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
        {td("Needed for HR's rule that verifies documents (Documents → Verify by rule). Once HR switches that rule on or to Try, scans of the documents it covers are sent to Anthropic. Nothing is sent before that.")}
      </p>
    </div>
  );
}
