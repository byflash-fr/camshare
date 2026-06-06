/**
 * Interface representing the translation dictionary structure for the application.
 */
export interface TranslationSet {
  title: string;
  description: string;
  generateBtn: string;
  linkReadyTitle: string;
  linkReadyDesc: string;
  copyBtn: string;
  copiedToast: string;
  waitingForConnection: string;
  connected: string;
  senderPromptTitle: string;
  senderPromptDesc: string;
  startSharingBtn: string;
  live: string;
  stopBtn: string;
  endedTitle: string;
  endedDesc: string;
  permissionError: string;
  connecting: string;
  backHomeBtn: string;
  roomFullTitle: string;
  roomFullDesc: string;
  switchCameraBtn: string;
  orSeparator: string;
  enterCodeTitle: string;
  shareCameraBtn: string;
  fourDigitCodeLabel: string;
  scanQrCodeDesc: string;
  invalidCodeError: string;
  micMutedToast: string;
  micUnmutedToast: string;
  noMicError: string;
  callEnded: string;
  linkExpiredTitle: string;
  linkExpiredDesc: string;
}

/**
 * Translation dictionary mappings for English and French.
 */
export const translations: Record<'en' | 'fr', TranslationSet> = {
  en: {
    title: 'InstantCam',
    description: 'Instant camera sharing. No sign-ups, no apps, just WebRTC streaming.',
    generateBtn: 'Generate Share Link',
    linkReadyTitle: 'Share Link Ready',
    linkReadyDesc: 'Send this link to the sender. The stream will appear here automatically.',
    copyBtn: 'Copy Link',
    copiedToast: 'Link copied to clipboard!',
    waitingForConnection: 'Waiting for connection...',
    connected: 'Connected',
    senderPromptTitle: 'Camera Share Request',
    senderPromptDesc: 'Start your camera to instantly share your feed with the receiver.',
    startSharingBtn: 'Start Sharing',
    live: 'LIVE',
    stopBtn: 'Stop',
    endedTitle: 'Call Ended',
    endedDesc: 'The stream session has ended.',
    permissionError: 'Camera permission denied. Please allow access to share your camera.',
    connecting: 'Connecting...',
    backHomeBtn: 'Go Back Home',
    roomFullTitle: 'Link Already in Use',
    roomFullDesc: 'This share link is already active with another sender. A session can only have one camera stream at a time.',
    switchCameraBtn: 'Switch Camera',
    orSeparator: 'OR',
    enterCodeTitle: 'Share Your Camera',
    shareCameraBtn: 'Share Camera',
    fourDigitCodeLabel: '4-Digit Share Code:',
    scanQrCodeDesc: 'Scan this QR code with a phone to share its camera instantly.',
    invalidCodeError: 'Invalid or expired code. Please try again.',
    micMutedToast: 'Microphone muted',
    micUnmutedToast: 'Microphone unmuted',
    noMicError: 'No microphone found',
    callEnded: 'Call ended',
    linkExpiredTitle: 'Link Expired',
    linkExpiredDesc: 'This share link is out of date or no longer exists. Please ask the receiver for a new code or link.',
  },
  fr: {
    title: 'InstantCam',
    description: 'Partage de caméra instantané. Sans inscription, sans application, simplement via WebRTC.',
    generateBtn: 'Générer le Lien de Partage',
    linkReadyTitle: 'Lien Prêt à Partager',
    linkReadyDesc: 'Envoyez ce lien à l\'expéditeur. La vidéo s\'affichera ici automatiquement.',
    copyBtn: 'Copier le Lien',
    copiedToast: 'Lien copié dans le presse-papiers !',
    waitingForConnection: 'En attente de connexion...',
    connected: 'Connecté',
    senderPromptTitle: 'Demande de Partage de Caméra',
    senderPromptDesc: 'Lancez votre caméra pour partager instantanément votre flux avec le destinataire.',
    startSharingBtn: 'Démarrer le Partage',
    live: 'EN DIRECT',
    stopBtn: 'Arrêter',
    endedTitle: 'Appel Terminé',
    endedDesc: 'La session de partage est terminée.',
    permissionError: 'Accès caméra refusé. Veuillez autoriser l\'accès pour partager votre caméra.',
    connecting: 'Connexion en cours...',
    backHomeBtn: 'Retour à l\'Accueil',
    roomFullTitle: 'Lien déjà Utilisé',
    roomFullDesc: 'Ce lien de partage est déjà actif avec un autre expéditeur. Une session ne peut avoir qu\'un seul flux vidéo à la fois.',
    switchCameraBtn: 'Changer de Caméra',
    orSeparator: 'OU',
    enterCodeTitle: 'Partager Votre Caméra',
    shareCameraBtn: 'Partager la Caméra',
    fourDigitCodeLabel: 'Code de Partage à 4 Chiffres :',
    scanQrCodeDesc: 'Scannez ce code QR avec un téléphone pour partager sa caméra instantanément.',
    invalidCodeError: 'Code invalide ou expiré. Veuillez réessayer.',
    micMutedToast: 'Microphone coupé',
    micUnmutedToast: 'Microphone activé',
    noMicError: 'Aucun microphone trouvé',
    callEnded: 'Appel terminé',
    linkExpiredTitle: 'Lien Expiré',
    linkExpiredDesc: 'Ce lien de partage est obsolète ou n\'existe plus. Veuillez demander un nouveau code ou lien au destinataire.',
  },
};
