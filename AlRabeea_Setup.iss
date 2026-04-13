[Setup]
; معلومات التطبيق الأساسية
AppName=نظام مستشفى الربيع المتكامل
AppVersion=2.0
AppPublisher=Al-Rabeea Hospital
; تحديد مسار التثبيت
DefaultDirName={autopf}\AlRabeeaHospital
DefaultGroupName=نظام مستشفى الربيع
; اسم ومسار ملف التنصيب النهائي
OutputDir=.\Installer
OutputBaseFilename=AlRabeea_Full_Setup
Compression=lzma
SolidCompression=yes
PrivilegesRequired=admin

[Languages]
Name: "arabic"; MessagesFile: "compiler:Languages\Arabic.isl"

[Files]
; الملفات الأساسية للواجهة
Source: "index.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "styles.css"; DestDir: "{app}"; Flags: ignoreversion
Source: "app.js"; DestDir: "{app}"; Flags: ignoreversion

; ملفات الخادم وقاعدة البيانات
Source: "server.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "package-lock.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "data.json"; DestDir: "{app}"; Flags: ignoreversion; Permissions: users-modify

; مجلد الأقسام (المحاسب، الطبيب، المختبر)
Source: "roles\*"; DestDir: "{app}\roles"; Flags: ignoreversion recursesubdirs createallsubdirs

; ملف التشغيل
Source: "Start_AlRabeea.bat"; DestDir: "{app}"; Flags: ignoreversion

; ملاحظة: يفضل تثبيت Node.js على الجهاز المستهدف لكي يعمل السيرفر
; يمكن تضمين الـ node_modules إذا كان حجمها معقولاً
Source: "node_modules\*"; DestDir: "{app}\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
; إنشاء اختصار للتشغيل من خلال ملف الـ Bat
Name: "{autodesktop}\نظام مستشفى الربيع"; Filename: "{app}\Start_AlRabeea.bat"; IconFilename: "{app}\styles.css"; IconIndex: 0
Name: "{group}\نظام مستشفى الربيع"; Filename: "{app}\Start_AlRabeea.bat"

[Run]
; تشغيل البرنامج تلقائياً بعد انتهاء التثبيت
Filename: "{app}\Start_AlRabeea.bat"; Description: "تشغيل النظام الآن"; Flags: shellexec postinstall nowait
