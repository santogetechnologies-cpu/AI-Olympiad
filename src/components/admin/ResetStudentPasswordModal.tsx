import { useState } from 'react'
import toast from 'react-hot-toast'
import { KeyRound, RefreshCw, Copy, Eye, EyeOff, Mail, CheckCircle2 } from 'lucide-react'
import { Button } from '../ui'
import { supabase } from '../../lib/supabase'
import { authService } from '../../services/authService'

interface Props {
  student: { id: string; full_name?: string | null; email?: string | null; student_id_number?: string | null }
  onClose: () => void
}

/** Readable random password without look-alike characters (0/O, 1/l/I). */
function generatePassword(length = 10) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '@#$%&*']
  const all = sets.join('')
  const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]
  const chars = [...sets.map(pick), ...Array.from({ length: length - sets.length }, () => pick(all))]
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

export function ResetStudentPasswordModal({ student, onClose }: Props) {
  const [password, setPassword] = useState(() => generatePassword())
  const [show, setShow] = useState(true)
  const [requireChange, setRequireChange] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sendingEmail, setSendingEmail] = useState(false)
  const [done, setDone] = useState(false)

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Copied to clipboard')
    } catch {
      toast.error('Could not copy — select and copy it manually')
    }
  }

  const reset = async () => {
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters')
      return
    }
    setSaving(true)
    try {
      const { error } = await supabase.rpc('admin_reset_student_password', {
        p_student_id: student.id,
        p_new_password: password,
        p_require_change: requireChange,
      })
      if (error) throw new Error(error.message)
      setDone(true)
      toast.success('Password reset')
    } catch (err: any) {
      toast.error(err.message || 'Failed to reset password')
    } finally {
      setSaving(false)
    }
  }

  const sendEmail = async () => {
    if (!student.email) return
    setSendingEmail(true)
    try {
      await authService.resetPasswordRequest(student.email)
      toast.success(`Reset link sent to ${student.email}`)
    } catch (err: any) {
      toast.error(err.message || 'Failed to send reset email')
    } finally {
      setSendingEmail(false)
    }
  }

  const credentials = `Email: ${student.email}\nTemporary password: ${password}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => !saving && onClose()} />
      <div className="relative bg-white rounded-3xl shadow-2xl p-6 sm:p-7 w-full max-w-md flex flex-col space-y-4 border border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center shrink-0 border border-amber-200">
            <KeyRound size={24} />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-black text-slate-900">Reset Student Password</h3>
            <p className="text-xs text-slate-500 truncate">{student.full_name || 'Unnamed'} · {student.email}</p>
          </div>
        </div>

        {done ? (
          <>
            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 space-y-3">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-900"><CheckCircle2 size={16} /> Password updated</p>
              <pre className="text-xs font-mono bg-white rounded-xl border border-emerald-100 p-3 whitespace-pre-wrap break-all">{credentials}</pre>
              <p className="text-[11px] text-emerald-800">
                Share these with the student. They have been signed out of other devices
                {requireChange ? ' and will be asked to set their own password at next login.' : '.'}
              </p>
            </div>
            <div className="flex gap-2.5 justify-end pt-2 border-t border-slate-100">
              <Button variant="outline" size="sm" icon={<Copy size={14} />} onClick={() => copy(credentials)}>Copy details</Button>
              <Button size="sm" onClick={onClose}>Done</Button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600">New temporary password</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-9 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    autoComplete="new-password"
                  />
                  <button type="button" onClick={() => setShow(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <Button variant="outline" size="md" title="Generate new" onClick={() => setPassword(generatePassword())}><RefreshCw size={14} /></Button>
                <Button variant="outline" size="md" title="Copy" onClick={() => copy(password)}><Copy size={14} /></Button>
              </div>
              <p className={`text-[11px] ${password.length < 6 ? 'text-rose-600' : 'text-slate-500'}`}>At least 6 characters.</p>
            </div>

            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={requireChange} onChange={e => setRequireChange(e.target.checked)} />
              <span>Ask the student to choose a new password at next login</span>
            </label>

            <p className="text-[11px] text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-200">
              The old password stops working immediately and the student is signed out of all devices.
            </p>

            <div className="flex flex-wrap gap-2.5 justify-between pt-2 border-t border-slate-100">
              <Button variant="ghost" size="sm" icon={<Mail size={14} />} loading={sendingEmail} disabled={!student.email || saving} onClick={sendEmail}
                title="Email the student a link to set their own password">
                Email reset link instead
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
                <Button size="sm" icon={<KeyRound size={14} />} loading={saving} disabled={password.length < 6} onClick={reset}>Reset Password</Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
