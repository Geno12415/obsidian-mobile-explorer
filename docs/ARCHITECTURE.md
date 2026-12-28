# ARCHITECTURE

## المكونات
| الملف | المسؤولية |
|---|---|
| `src/main.ts` | تسجيل الـview، الإعدادات (data.json)، المجلد الرئيسي (localStorage)، الأوامر، Auto-reveal |
| `src/view.ts` | الرسم والتنقل، السحب باللمس والماوس، الضغطة الطويلة والقايمة، الترتيب، وضع التحديد، الهيدر الواحد على التليفون |
| `src/print.ts` | تحويل النوتة لـ PDF ومشاركتها |
| `styles.css` | الشكل |

## مسار البيانات
- بيقرا الملفات من `app.vault` ويرسم محتوى المجلد الحالي بس.
- النقل بـ `app.fileManager.renameFile`، والحذف عن طريق Obsidian.
- الهيدر الواحد: IntersectionObserver يحط class `mobile-explorer-owns-header` لما المستكشف ظاهر، فيستخبى `.workspace-drawer-header`.

## الإصدار
`release.yml` على كل push لـ `main`: lint ← رفع رقم الـpatch ← build ← tag و release على GitHub. commit فيه `[skip ci]` مايعملش إصدار (للتوثيق بس).

## قيود
- نفس الـid `mobile-explorer`.
- لازم يشتغل على التليفون (`isDesktopOnly: false`).
