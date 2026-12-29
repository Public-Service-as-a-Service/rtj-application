/**
 * Documents module — the letters and decisions the service issues. The templates are HTML files in
 * {@code src/main/resources/documents} and the PDF is created here, without any other service.
 *
 * Used by the type modules (egensotning) and, through {@code /documents}, by the web backend. Stores
 * nothing: the caller saves the document as an attachment.
 */
@ApplicationModule(displayName = "Documents")
package se.sundsvall.rtjmanagement.documents;

import org.springframework.modulith.ApplicationModule;
