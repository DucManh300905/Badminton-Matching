import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { toApiError } from '../api/client';
import { postsApi } from '../api/posts';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import { CoverPicker } from '../components/PostCover';
import { useAuth } from '../context/AuthContext';
import { Alert, FieldError, IconText } from '../components/ui';
import { HANOI_AREAS, LEVEL_LABELS, SKILL_LEVELS, type SkillLevel } from '../utils/constants';
import { emptyPostForm, formToInput, type PostFormValues } from '../utils/postForm';

const SLOT_INPUTS = [
  ['slotsMale', 'Nam'],
  ['slotsFemale', 'Nữ'],
  ['slotsAny', 'Chung'],
] as const;

const MAX_SLOTS = 20;

/** Tiêu đề từng nhóm của biểu mẫu, đánh số 1-2-3 */
function StepTitle({ n, children, note }: { n: number; children: string; note?: string }) {
  return (
    <h2 className="form-step__title">
      <span className="form-step__num" aria-hidden="true">
        {n}
      </span>
      {children}
      {note && <span className="label__note">{note}</span>}
    </h2>
  );
}

/** Ô số có nút − / + (vẫn gõ được số trực tiếp) */
function Stepper({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const n = Number(value) || 0;
  const step = (d: number) => onChange(String(Math.min(MAX_SLOTS, Math.max(0, n + d))));
  return (
    <div className="stepper">
      <label htmlFor={id} className="stepper__label">
        {label}
      </label>
      <div className="stepper__row">
        <button type="button" className="stepper__btn" aria-label={`Bớt một chỗ ${label}`} disabled={n <= 0} onClick={() => step(-1)}>
          <Icon name="minus" size={18} />
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_SLOTS}
          className="stepper__input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="stepper__btn" aria-label={`Thêm một chỗ ${label}`} disabled={n >= MAX_SLOTS} onClick={() => step(1)}>
          <Icon name="plus" size={18} />
        </button>
      </div>
    </div>
  );
}

/**
 * Dải trình độ: bấm một mức ngoài khoảng đang chọn để nới tới mức đó,
 * bấm mức trong khoảng để thu đầu gần hơn về mức đó. Hai ô chọn bên dưới để chỉnh chính xác.
 */
function nextRange(min: number, max: number, i: number): [number, number] {
  if (i < min) return [i, max];
  if (i > max) return [min, i];
  if (min === max) return [i, i];
  return i - min <= max - i ? [i, max] : [min, i];
}

export default function PostNewPage() {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const [form, setForm] = useState<PostFormValues>(() => emptyPostForm(new Date(), user?.phone));

  const [cover, setCover] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function set<K extends keyof PostFormValues>(key: K, value: PostFormValues[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const levelMinIdx = SKILL_LEVELS.indexOf(form.levelMin);
  const levelMaxIdx = SKILL_LEVELS.indexOf(form.levelMax);
  function pickLevel(i: number) {
    const [lo, hi] = nextRange(levelMinIdx, Math.max(levelMinIdx, levelMaxIdx), i);
    setForm((f) => ({ ...f, levelMin: SKILL_LEVELS[lo], levelMax: SKILL_LEVELS[hi] }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFields({});
    try {
      const input = formToInput(form);
      const post = await postsApi.create(input);
      // Số vừa lưu vào hồ sơ: cập nhật luôn ở máy để lần sau tự điền
      if (input.savePhone && user && !user.phone) setUser({ ...user, phone: post.author.phone ?? undefined });
      // Kèo đã tạo; ảnh bìa lỗi (mạng, ảnh hỏng…) thì vẫn vào trang kèo, chủ kèo thêm lại ở đó
      if (cover) await postsApi.uploadCover(post.id, cover).catch(() => undefined);
      navigate(`/keo/${post.id}`);
    } catch (err) {
      const info = toApiError(err);
      setError(info.message);
      setFields(info.fields);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ to: '/', label: 'Danh sách kèo' }]}
        title="Đăng kèo mới"
        subtitle="Điền thông tin kèo. Chi phí thật (sân, cầu, nước, ăn…) bạn nhập sau trong trang kèo."
      />

      <form onSubmit={handleSubmit} className="card form-narrow">
        {error && (
          <div className="notice">
            <Alert>{error}</Alert>
          </div>
        )}

        <section className="form-section">
          <StepTitle n={1}>Sân và giờ chơi</StepTitle>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="courtName" className="label">
                Tên sân *
              </label>
              <input
                id="courtName"
                required
                className="input"
                value={form.courtName}
                onChange={(e) => set('courtName', e.target.value)}
              />
              <FieldError message={fields.courtName} />
            </div>
            <div className="field">
              <label htmlFor="district" className="label">
                Khu vực *
              </label>
              <select
                id="district"
                required
                className="input"
                value={form.district}
                onChange={(e) => set('district', e.target.value)}
              >
                <option value="">Chọn khu vực</option>
                {HANOI_AREAS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <FieldError message={fields.district} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="address" className="label">
              Địa chỉ sân
            </label>
            <input
              id="address"
              className="input"
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
            />
            <FieldError message={fields.address} />
          </div>
          <div className="field">
            <label htmlFor="date" className="label">
              Ngày *
            </label>
            <input
              id="date"
              type="date"
              required
              className="input"
              value={form.date}
              onChange={(e) => set('date', e.target.value)}
            />
          </div>
          <div className="grid-2 grid-2--keep">
            <div className="field">
              <label htmlFor="startTime" className="label">
                Bắt đầu *
              </label>
              <input
                id="startTime"
                type="time"
                required
                className="input"
                value={form.startTime}
                onChange={(e) => set('startTime', e.target.value)}
              />
              <FieldError message={fields.startsAt} />
            </div>
            <div className="field">
              <label htmlFor="endTime" className="label">
                Kết thúc *
              </label>
              <input
                id="endTime"
                type="time"
                required
                className="input"
                value={form.endTime}
                onChange={(e) => set('endTime', e.target.value)}
              />
              <FieldError message={fields.endsAt} />
            </div>
          </div>
        </section>

        <section className="form-section">
          <fieldset>
            <legend className="sr-only">Cần thêm bao nhiêu người?</legend>
            <StepTitle n={2}>Người chơi và chi phí</StepTitle>
            <p className="label" aria-hidden="true">Cần thêm bao nhiêu người?</p>
            <div className="stepper-grid">
              {SLOT_INPUTS.map(([key, label]) => (
                <Stepper key={key} id={key} label={label} value={form[key]} onChange={(v) => set(key, v)} />
              ))}
            </div>
            <FieldError message={fields.slots} />
          </fieldset>

          <div className="field">
            <p className="label" id="level-range-label">
              Trình độ
            </p>
            <div data-testid="level-range" className="level-range" role="group" aria-labelledby="level-range-label">
              {SKILL_LEVELS.map((l, i) => {
                const on = i >= levelMinIdx && i <= levelMaxIdx;
                return (
                  <button
                    key={l}
                    type="button"
                    className={`level-range__step${on ? ' level-range__step--on' : ''}`}
                    aria-pressed={on}
                    aria-label={LEVEL_LABELS[l]}
                    title={LEVEL_LABELS[l]}
                    onClick={() => pickLevel(i)}
                  />
                );
              })}
            </div>
            <div className="level-range__ends">
              <label className="level-range__end">
                <span>Từ</span>
                <select
                  id="levelMin"
                  className="input"
                  value={form.levelMin}
                  onChange={(e) => set('levelMin', e.target.value as SkillLevel)}
                >
                  {SKILL_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {LEVEL_LABELS[l]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="level-range__end">
                <span>Đến</span>
                <select
                  id="levelMax"
                  className="input"
                  value={form.levelMax}
                  onChange={(e) => set('levelMax', e.target.value as SkillLevel)}
                >
                  {SKILL_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {LEVEL_LABELS[l]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <FieldError message={fields.levelMin} />
          </div>

          <div className="field">
            <label htmlFor="price" className="label">
              Chi phí dự kiến mỗi người (đồng)
            </label>
            <input
              id="price"
              type="number"
              min={0}
              step={1000}
              className="input"
              value={form.pricePerPerson}
              onChange={(e) => set('pricePerPerson', e.target.value)}
            />
            <FieldError message={fields.pricePerPerson} />
          </div>
        </section>

        <section className="form-section">
          <StepTitle n={3} note="(không bắt buộc)">
            Thêm cho kèo
          </StepTitle>
          <div className="field">
            <label htmlFor="contactPhone" className="label">
              Số điện thoại liên hệ <span className="label__note">(không bắt buộc)</span>
            </label>
            <input
              id="contactPhone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className="input"
              placeholder="Ví dụ: 0912 345 678"
              value={form.contactPhone}
              onChange={(e) => set('contactPhone', e.target.value)}
            />
            <FieldError message={fields.contactPhone} />
            {form.contactPhone.trim() ? (
              <p className="hint">
                Chỉ người đã tham gia kèo mới thấy, để gọi hoặc nhắn Zalo khi cần.
                {user?.phone && form.contactPhone.trim() !== user.phone && ' Số này chỉ dùng cho kèo này, hồ sơ giữ nguyên.'}
              </p>
            ) : (
              <p className="hint hint--warn">Người tham gia sẽ không gọi được cho bạn.</p>
            )}
            {!user?.phone && form.contactPhone.trim() && (
              <label className="checkbox">
                <input type="checkbox" checked={form.savePhone} onChange={(e) => set('savePhone', e.target.checked)} />
                <span>Lưu số này vào hồ sơ, lần sau tự điền</span>
              </label>
            )}
          </div>

          <div className="field">
            <p className="label">
              <IconText icon="image">Ảnh bìa</IconText>
            </p>
            <CoverPicker file={cover} onChange={setCover} />
          </div>

          <div className="field">
            <label htmlFor="note" className="label">
              <IconText icon="note">Ghi chú</IconText>
            </label>
            <textarea
              id="note"
              rows={3}
              className="input"
              value={form.note}
              onChange={(e) => set('note', e.target.value)}
            />
          </div>
        </section>

        <div className="form-footer form-footer--sticky">
          <button type="button" className="btn btn--outline" onClick={() => navigate(-1)}>
            Hủy
          </button>
          <button type="submit" className="btn btn--accent" disabled={submitting}>
            {submitting ? 'Đang đăng…' : 'Đăng kèo'}
          </button>
        </div>
      </form>
    </>
  );
}
