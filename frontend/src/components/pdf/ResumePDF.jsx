import React from 'react';
import { Document, Page, Text, View, StyleSheet, Link } from '@react-pdf/renderer';
import {pointText,entryLines,skillText,printableResume} from './pdfContent.js';

const safeUrl = (url) => {
    if (!url) return '';
    const trimmed = url.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
    return `https://${trimmed}`;
};

const formatDates = (start, end) => {
    if (start && end) return `${start} - ${end}`;
    return start || end || '';
};

// Keep short entries on one page. Oversized entries must still be able to flow.
const canSplitEntry = entry => {
    const lines = entryLines(entry);
    return lines.length > 3 || lines.join(' ').length > 400 ||
        [entry.name, entry.company, entry.position, entry.subtitle].join(' ').length > 200;
};

const getStylesConfig = (docStyle) => {
    const isHelvetica = docStyle?.fontFamily !== 'Times-Roman';
    const baseSize = Math.max(8, Math.min(18, Number(docStyle?.fontSize) || 10));
    
    const marginsMap = { compact: 24, standard: 36, spacious: 48 };
    const lineSpacingMap = { tight: 1.15, standard: 1.25, loose: 1.4 };

    return {
        fonts: {
            regular: isHelvetica ? 'Helvetica' : 'Times-Roman',
            bold: isHelvetica ? 'Helvetica-Bold' : 'Times-Bold',
            italic: isHelvetica ? 'Helvetica-Oblique' : 'Times-Italic',
            size: baseSize,
            h1: baseSize * 2.4,    
            h2: baseSize * 1.2,   
            h3: baseSize * 1.05,   
            small: baseSize * 0.95  
        },
        layout: {
            padding: marginsMap[docStyle?.margins] || 36,
            lineHeight: lineSpacingMap[docStyle?.lineSpacing] || 1.25
        }
    };
};

const ContactRenderer = ({ personal, justify, fontSize }) => {
    const items = [];
    if (personal.phone) items.push({ type: 'text', val: personal.phone });
    if (personal.email) items.push({ type: 'text', val: personal.email });
    if (personal.linkedin) items.push({ type: 'link', val: personal.linkedin, label: personal.linkedinLabel || 'LinkedIn' });
    if (personal.github) items.push({ type: 'link', val: personal.github, label: personal.githubLabel || 'GitHub' });
    if (personal.website) items.push({ type: 'link', val: personal.website, label: personal.website });
    if (personal.location) items.push({ type: 'text', val: personal.location });
    
    if (!items.length && !personal.headline) return null;

    const alignVal = justify === 'center' ? 'center' : (justify === 'flex-start' ? 'flex-start' : 'flex-end');

    return (
        <View>
        {personal.headline && <Text style={{ textAlign: justify === 'center' ? 'center' : 'left', fontSize: fontSize + 1, marginBottom: 4 }}>{personal.headline}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: alignVal, marginBottom: 8 }}>
            {items.map((item, index) => (
                <View key={index} style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '100%', marginBottom: 2 }}>
                    {item.type === 'link' ? (
                        <Link src={safeUrl(item.val)} style={{ fontSize, flexShrink: 1, color: '#000', textDecoration: 'none' }}>
                            {item.label}
                        </Link>
                    ) : (
                        <Text style={{ fontSize, flexShrink: 1, color: '#000' }}>{item.val}</Text>
                    )}
                    {index < items.length - 1 && (
                        <Text style={{ fontSize, flexShrink: 1, color: '#000', marginHorizontal: 6 }}>|</Text>
                    )}
                </View>
            ))}
        </View>
        </View>
    );
};

const HarvardTemplate = ({ data, config }) => {
    const styles = StyleSheet.create({
        page: { fontFamily: config.fonts.regular, fontSize: config.fonts.size, padding: config.layout.padding, color: '#000', lineHeight: config.layout.lineHeight },
        headerText: { textAlign: 'center', marginBottom: 10 },
        name: { fontFamily: config.fonts.bold, fontSize: config.fonts.h1, lineHeight: 1.15, maxWidth: '100%', textTransform: 'uppercase', marginBottom: 4 },
        sectionTitle: { fontFamily: config.fonts.bold, fontSize: config.fonts.h2, lineHeight: 1.2, textTransform: 'uppercase', borderTopWidth: 1, borderTopColor: '#000', borderBottomWidth: 1, borderBottomColor: '#000', paddingVertical: 2, marginBottom: 4, marginTop: 10, textAlign: 'center' },
        row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 1 },
        bold: { fontFamily: config.fonts.bold, fontSize: config.fonts.h3, flexShrink: 1 },
        italic: { fontFamily: config.fonts.italic },
        bulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 2, paddingLeft: 8 },
        bullet: { width: 14, fontFamily: config.fonts.bold },
        bulletText: { flex: 1, textAlign: 'left' },
        sectionBlock: { marginBottom: 8 }
    });

    const personal = data.personalInfo || data.personalDetails || {};
    const sections = data.sections || [];
    const fullName = personal.name || `${personal.firstName || ''} ${personal.lastName || ''}`.trim() || 'Your Name';

    return (
        <Page size="A4" style={styles.page}>
            <View style={styles.headerText}>
                <Text style={styles.name}>{fullName}</Text>
                <ContactRenderer personal={personal} justify="center" fontSize={config.fonts.small} />
            </View>

            {sections.map((section, idx) => {
                if (section.key === 'personalDetails') return null;

                if (section.key === 'summary' && data.summary) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        <Text style={{ textAlign: 'left' }}>{data.summary}</Text>
                    </View>
                );

                if (section.key === 'education' && data.education?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.education.map((edu, i) => (
                            <View key={i} style={{ marginBottom: 6 }}>
                                <View minPresenceAhead={21} style={styles.row}>
                                    <Text style={styles.bold}>{edu.institution}</Text>
                                    <Text>{edu.location || ''}</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text style={styles.italic}>{edu.degree} {edu.fieldOfStudy ? `in ${edu.fieldOfStudy}` : ''}</Text>
                                    <Text style={styles.italic}>{formatDates(edu.startDate, edu.endDate)}</Text>
                                </View>
                                {entryLines(edu).map((line, j) => (
                                    <Text key={j} style={{ marginTop: 2 }}>{line}</Text>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'experience' && data.experience?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.experience.map((exp, i) => (
                            <View key={i} wrap={canSplitEntry(exp)} style={{ marginBottom: 8 }}>
                                <View minPresenceAhead={56} style={styles.row}>
                                    <Text style={styles.bold}>{exp.position || exp.title || exp.jobTitle}</Text>
                                    <Text>{formatDates(exp.startDate, exp.endDate)}</Text>
                                </View>
                                <View style={styles.row}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                                        <Text style={styles.italic}>{exp.company}</Text>
                                        {exp.link && (
                                            <Text style={{ fontFamily: config.fonts.regular, marginLeft: 4 }}>
                                                <Link src={safeUrl(exp.link)} style={{ color: '#000', textDecoration: 'none' }}>[{exp.linkLabel || 'Link'}]</Link>
                                            </Text>
                                        )}
                                    </View>
                                    {exp.location && <Text style={styles.italic}>{exp.location}</Text>}
                                </View>
                                {entryLines(exp).map((d, j) => (
                                    <View key={j} wrap={d.length > 320} style={styles.bulletRow}>
                                        <Text style={styles.bullet}>•</Text>
                                        <Text style={styles.bulletText}>{d}</Text>
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'projects' && data.projects?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.projects.map((proj, i) => (
                            <View key={i} wrap={canSplitEntry(proj)} style={{ marginBottom: 6 }}>
                                <View minPresenceAhead={50} style={styles.row}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                                        <Text style={styles.bold}>{proj.name || proj.title}</Text>
                                        {proj.link && (
                                            <Text style={{ fontFamily: config.fonts.regular, marginLeft: 6 }}>
                                                <Link src={safeUrl(proj.link)} style={{ color: '#000', textDecoration: 'none' }}>[{proj.linkLabel || 'Link'}]</Link>
                                            </Text>
                                        )}
                                    </View>
                                    {proj.date && <Text>{proj.date}</Text>}
                                </View>
                                {proj.subtitle && (
                                    <View style={styles.row}>
                                        <Text style={styles.italic}>{proj.subtitle}</Text>
                                    </View>
                                )}
                                {entryLines(proj).map((d, j) => (
                                    <View key={j} wrap={d.length > 320} style={styles.bulletRow}>
                                        <Text style={styles.bullet}>•</Text>
                                        <Text style={styles.bulletText}>{d}</Text>
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'certifications' && data.certifications?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.certifications.map((certification, i) => (
                            <View key={i} style={styles.row}>
                                <Text style={styles.bulletText}>
                                    <Text style={styles.bold}>{certification.name}</Text>
                                    {certification.issuer ? ' — ' + certification.issuer : ''}
                                </Text>
                                <Text style={styles.bulletText}>{certification.date || ''}</Text>
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'skills' && data.skills?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        <View style={{ paddingLeft: 4 }}>
                            {data.skills.map((group, j) => (
                                <View key={j} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 2 }}>
                                    <Text style={styles.bulletText}>
                                        {group?.category && <Text style={{ fontFamily: config.fonts.bold }}>{group.category}: </Text>}
                                        {skillText(group)}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                );

                if (section.isCustom && data[section.key]) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {section.type === 'text' ? <Text style={{ paddingLeft: 4 }}>{data[section.key]}</Text> : section.type === 'bullets' ? (
                            (Array.isArray(data[section.key]) ? data[section.key] : []).map((point,j)=>(
                                <View key={j} style={styles.row}>
                                    <Text style={styles.bulletText}>• {pointText(point)}</Text>
                                    {point?.date ? <Text>{point.date}</Text> : null}
                                </View>
                            ))
                        ) : (
                            section.title.toLowerCase() === 'languages' ? (
                                <Text style={{ paddingLeft: 4 }}>
                                    {(Array.isArray(data[section.key]) ? data[section.key] : [])
                                        .map(lang => typeof lang === 'string' ? lang : entryLines(lang,'bulletPoints').join(' '))
                                        .join(' | ')}
                                </Text>
                            ) : (
                                Array.isArray(data[section.key]) && data[section.key].map((item, i) => (
                                    <View key={i} style={{ marginBottom: 6 }}>
                                        <View style={styles.row}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                                <Text style={styles.bold}>{item.title}</Text>
                                                {item.link && (
                                                    <Text style={{ fontFamily: config.fonts.regular, marginLeft: 4 }}>
                                                        <Link src={safeUrl(item.link)} style={{ color: '#000', textDecoration: 'none' }}>[{item.linkLabel || 'Link'}]</Link>
                                                    </Text>
                                                )}
                                            </View>
                                            <Text>{item.date}</Text>
                                        </View>
                                        {entryLines(item,'bulletPoints').map((b, bIdx) => (
                                            <View key={bIdx} style={styles.bulletRow}>
                                                <Text style={styles.bullet}>•</Text>
                                                <Text style={styles.bulletText}>{b}</Text>
                                            </View>
                                        ))}
                                    </View>
                                ))
                            )
                        )}
                    </View>
                );

                return null;
            })}
        </Page>
    );
};

const JakesTemplate = ({ data, config }) => {
    const styles = StyleSheet.create({
        page: { padding: config.layout.padding, fontFamily: config.fonts.regular, fontSize: config.fonts.size, color: '#000', lineHeight: config.layout.lineHeight },
        header: { textAlign: 'center', marginBottom: 8 },
        name: { fontFamily: config.fonts.bold, fontSize: config.fonts.h1, lineHeight: 1.15, maxWidth: '100%', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
        
        sectionTitle: { 
            fontFamily: config.fonts.bold, 
            fontSize: config.fonts.h2, lineHeight: 1.2,
            textTransform: 'uppercase',
            borderBottomWidth: 1, 
            borderBottomColor: '#000', 
            paddingBottom: 2,  
            marginBottom: 4,   
            marginTop: 10,     
            color: '#000' 
        },
        
        row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 1 },
        bold: { fontFamily: config.fonts.bold, fontSize: config.fonts.h3, flexShrink: 1 },
        italic: { fontFamily: config.fonts.italic },
        bulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 2, paddingLeft: 12 },
        bullet: { width: 12, fontFamily: config.fonts.regular },
        bulletText: { flex: 1, textAlign: 'left' },
        sectionBlock: { marginBottom: 6 }
    });

    const personal = data.personalInfo || data.personalDetails || {};
    const sections = data.sections || [];
    const fullName = personal.name || `${personal.firstName || ''} ${personal.lastName || ''}`.trim() || 'Your Name';

    return (
        <Page size="A4" style={styles.page}>
            <View style={styles.header}>
                <Text style={styles.name}>{fullName}</Text>
                <ContactRenderer personal={personal} justify="center" fontSize={config.fonts.small} />
            </View>

            {sections.map((section, idx) => {
                if (section.key === 'personalDetails') return null;

                if (section.key === 'summary' && data.summary) return (
                    <View key={idx}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        <Text style={{ textAlign: 'left', paddingLeft: 4 }}>{data.summary}</Text>
                    </View>
                );

                if (section.key === 'education' && data.education?.length > 0) return (
                    <View key={idx}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.education.map((edu, i) => (
                            <View key={i} style={styles.sectionBlock}>
                                <View minPresenceAhead={21} style={styles.row}>
                                    <Text style={styles.bold}>{edu.institution}</Text>
                                    <Text>{edu.location || ''}</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text style={styles.italic}>{edu.degree} {edu.fieldOfStudy ? `in ${edu.fieldOfStudy}` : ''}</Text>
                                    <Text style={styles.italic}>{formatDates(edu.startDate, edu.endDate)}</Text>
                                </View>
                                {entryLines(edu).map((line, j) => (
                                    <Text key={j} style={{ marginTop: 2 }}>{line}</Text>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'experience' && data.experience?.length > 0) return (
                    <View key={idx}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.experience.map((exp, i) => (
                            <View key={i} wrap={canSplitEntry(exp)} style={styles.sectionBlock}>
                                <View minPresenceAhead={56} style={styles.row}>
                                    <Text style={styles.bold}>{exp.position || exp.title || exp.jobTitle}</Text>
                                    <Text>{formatDates(exp.startDate, exp.endDate)}</Text>
                                </View>
                                <View style={styles.row}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                                        <Text style={styles.italic}>{exp.company}</Text>
                                        {exp.link && (
                                            <Text style={{ fontFamily: config.fonts.regular, marginLeft: 4 }}>
                                                <Link src={safeUrl(exp.link)} style={{ color: '#000', textDecoration: 'none' }}>[{exp.linkLabel || 'Link'}]</Link>
                                            </Text>
                                        )}
                                    </View>
                                    {exp.location && <Text style={styles.italic}>{exp.location}</Text>}
                                </View>
                                {entryLines(exp).map((d, j) => (
                                    <View key={j} wrap={d.length > 320} style={styles.bulletRow}>
                                        <Text style={styles.bullet}>•</Text>
                                        <Text style={styles.bulletText}>{d}</Text>
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'projects' && data.projects?.length > 0) return (
                    <View key={idx}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.projects.map((proj, i) => (
                            <View key={i} wrap={canSplitEntry(proj)} style={styles.sectionBlock}>
                                <View minPresenceAhead={50} style={styles.row}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                                        <Text style={styles.bold}>{proj.name || proj.title}</Text>
                                        {proj.link && (
                                            <Text style={{ fontFamily: config.fonts.regular, marginLeft: 6 }}>
                                                <Link src={safeUrl(proj.link)} style={{ color: '#000', textDecoration: 'none' }}>[{proj.linkLabel || 'Link'}]</Link>
                                            </Text>
                                        )}
                                    </View>
                                    {proj.date && <Text>{proj.date}</Text>}
                                </View>
                                {proj.subtitle && (
                                    <View style={styles.row}>
                                        <Text style={styles.italic}>{proj.subtitle}</Text>
                                    </View>
                                )}
                                {entryLines(proj).map((d, j) => (
                                    <View key={j} wrap={d.length > 320} style={styles.bulletRow}>
                                        <Text style={styles.bullet}>•</Text>
                                        <Text style={styles.bulletText}>{d}</Text>
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'certifications' && data.certifications?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.certifications.map((certification, i) => (
                            <View key={i} style={styles.row}>
                                <Text style={styles.bulletText}>
                                    <Text style={styles.bold}>{certification.name}</Text>
                                    {certification.issuer ? ' — ' + certification.issuer : ''}
                                </Text>
                                <Text style={styles.bulletText}>{certification.date || ''}</Text>
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'skills' && data.skills?.length > 0) return (
                    <View key={idx}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        <View style={{ paddingLeft: 4 }}>
                            {data.skills.map((group, j) => (
                                <View key={j} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 2 }}>
                                    <Text style={styles.bulletText}>
                                        {group?.category && <Text style={{ fontFamily: config.fonts.bold }}>{group.category}: </Text>}
                                        {skillText(group)}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                );

                if (section.isCustom && data[section.key]) return (
                    <View key={idx}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {section.type === 'text' ? <Text style={{ paddingLeft: 4 }}>{data[section.key]}</Text> : section.type === 'bullets' ? (
                            (Array.isArray(data[section.key]) ? data[section.key] : []).map((point,j)=>(
                                <View key={j} style={styles.row}>
                                    <Text style={styles.bulletText}>• {pointText(point)}</Text>
                                    {point?.date ? <Text>{point.date}</Text> : null}
                                </View>
                            ))
                        ) : (
                            section.title.toLowerCase() === 'languages' ? (
                                <Text style={{ paddingLeft: 4 }}>
                                    {(Array.isArray(data[section.key]) ? data[section.key] : [])
                                        .map(lang => typeof lang === 'string' ? lang : entryLines(lang,'bulletPoints').join(' '))
                                        .join(' | ')}
                                </Text>
                            ) : (
                                Array.isArray(data[section.key]) && data[section.key].map((item, i) => (
                                    <View key={i} style={styles.sectionBlock}>
                                        <View style={styles.row}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                                <Text style={styles.bold}>{item.title}</Text>
                                                {item.link && (
                                                    <Text style={{ fontFamily: config.fonts.regular, marginLeft: 4 }}>
                                                        <Link src={safeUrl(item.link)} style={{ color: '#000', textDecoration: 'none' }}>[{item.linkLabel || 'Link'}]</Link>
                                                    </Text>
                                                )}
                                            </View>
                                            <Text>{item.date}</Text>
                                        </View>
                                        {entryLines(item,'bulletPoints').map((b, bIdx) => (
                                            <View key={bIdx} style={styles.bulletRow}>
                                                <Text style={styles.bullet}>•</Text>
                                                <Text style={styles.bulletText}>{b}</Text>
                                            </View>
                                        ))}
                                    </View>
                                ))
                            )
                        )}
                    </View>
                );

                return null;
            })}
        </Page>
    );
};

const LatexTemplate = ({ data, config }) => {
    const styles = StyleSheet.create({
        page: { fontFamily: config.fonts.regular, fontSize: config.fonts.size, padding: config.layout.padding, color: '#000', lineHeight: config.layout.lineHeight },
        headerText: { textAlign: 'left', marginBottom: 10 },
        name: { fontFamily: config.fonts.bold, fontSize: config.fonts.h1, lineHeight: 1.15, maxWidth: '100%', marginBottom: 4 },
        sectionTitle: { fontFamily: config.fonts.bold, fontSize: config.fonts.h2, lineHeight: 1.2, textTransform: 'uppercase', borderBottomWidth: 1.5, borderBottomColor: '#000', paddingBottom: 2, marginBottom: 6, marginTop: 10 },
        row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 1 },
        bold: { fontFamily: config.fonts.bold, fontSize: config.fonts.h3, flexShrink: 1 },
        italic: { fontFamily: config.fonts.italic },
        bulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 2, paddingLeft: 12 },
        bullet: { width: 12, fontFamily: config.fonts.bold },
        bulletText: { flex: 1, textAlign: 'left' },
        sectionBlock: { marginBottom: 6 }
    });

    const personal = data.personalInfo || data.personalDetails || {};
    const sections = data.sections || [];
    const fullName = personal.name || `${personal.firstName || ''} ${personal.lastName || ''}`.trim() || 'Your Name';

    return (
        <Page size="A4" style={styles.page}>
            <View style={styles.headerText}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 4 }}>
                    <Text style={styles.name}>{fullName}</Text>
                </View>
                <ContactRenderer personal={personal} justify="flex-start" fontSize={config.fonts.small} />
            </View>

            {sections.map((section, idx) => {
                if (section.key === 'personalDetails') return null;

                if (section.key === 'summary' && data.summary) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        <Text style={{ textAlign: 'left', paddingLeft: 4 }}>{data.summary}</Text>
                    </View>
                );

                if (section.key === 'education' && data.education?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.education.map((edu, i) => (
                            <View key={i} style={{ marginBottom: 6 }}>
                                <View minPresenceAhead={21} style={styles.row}>
                                    <Text style={styles.bold}>{edu.degree} {edu.fieldOfStudy ? `in ${edu.fieldOfStudy}` : ''}</Text>
                                    <Text style={{ fontFamily: config.fonts.bold }}>{formatDates(edu.startDate, edu.endDate)}</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text>{edu.institution}</Text>
                                    <Text>{edu.location || ''}</Text>
                                </View>
                                {entryLines(edu).map((line, j) => (
                                    <Text key={j} style={{ marginTop: 2 }}>{line}</Text>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'experience' && data.experience?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.experience.map((exp, i) => (
                            <View key={i} wrap={canSplitEntry(exp)} style={{ marginBottom: 8 }}>
                                <View minPresenceAhead={56} style={styles.row}>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
                                        <Text style={styles.bold}>{exp.position || exp.title || exp.jobTitle}</Text>
                                        {exp.link && (
                                            <Text style={{ fontFamily: config.fonts.regular, marginLeft: 4 }}>
                                                <Link src={safeUrl(exp.link)} style={{ color: '#000', textDecoration: 'none' }}>[{exp.linkLabel || 'Link'}]</Link>
                                            </Text>
                                        )}
                                    </View>
                                    <Text style={{ fontFamily: config.fonts.bold }}>{formatDates(exp.startDate, exp.endDate)}</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text style={styles.italic}>{exp.company}</Text>
                                    {exp.location && <Text style={styles.italic}>{exp.location}</Text>}
                                </View>
                                {entryLines(exp).map((d, j) => (
                                    <View key={j} wrap={d.length > 320} style={styles.bulletRow}>
                                        <Text style={styles.bullet}>•</Text>
                                        <Text style={styles.bulletText}>{d}</Text>
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'projects' && data.projects?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.projects.map((proj, i) => (
                            <View key={i} wrap={canSplitEntry(proj)} style={{ marginBottom: 6 }}>
                                <View minPresenceAhead={50} style={styles.row}>
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                                        <Text style={styles.bold}>{proj.name || proj.title}</Text>
                                        {proj.link && (
                                            <Text style={{ fontFamily: config.fonts.regular, marginLeft: 4 }}>
                                                <Link src={safeUrl(proj.link)} style={{ color: '#000', textDecoration: 'none' }}>[{proj.linkLabel || 'Link'}]</Link>
                                            </Text>
                                        )}
                                    </View>
                                    {proj.date && <Text style={{ fontFamily: config.fonts.bold }}>{proj.date}</Text>}
                                </View>
                                {proj.subtitle && (
                                    <View style={styles.row}>
                                        <Text style={styles.italic}>{proj.subtitle}</Text>
                                    </View>
                                )}
                                {entryLines(proj).map((d, j) => (
                                    <View key={j} wrap={d.length > 320} style={styles.bulletRow}>
                                        <Text style={styles.bullet}>•</Text>
                                        <Text style={styles.bulletText}>{d}</Text>
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'certifications' && data.certifications?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {data.certifications.map((certification, i) => (
                            <View key={i} style={styles.row}>
                                <Text style={styles.bulletText}>
                                    <Text style={styles.bold}>{certification.name}</Text>
                                    {certification.issuer ? ' — ' + certification.issuer : ''}
                                </Text>
                                <Text style={styles.bulletText}>{certification.date || ''}</Text>
                            </View>
                        ))}
                    </View>
                );

                if (section.key === 'skills' && data.skills?.length > 0) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        <View style={{ paddingLeft: 4 }}>
                            {data.skills.map((group, j) => (
                                <View key={j} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 2 }}>
                                    <Text style={styles.bulletText}>
                                        {group?.category && <Text style={{ fontFamily: config.fonts.bold }}>{group.category}: </Text>}
                                        {skillText(group)}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                );

                if (section.isCustom && (
                    section.type === 'text'
                        ? Boolean(data[section.key])
                        : Array.isArray(data[section.key]) && data[section.key].length > 0
                )) return (
                    <View key={idx} style={styles.sectionBlock}>
                        <Text minPresenceAhead={38} style={styles.sectionTitle}>{section.title}</Text>
                        {section.type === 'text' ? (
                            <Text style={{ paddingLeft: 4 }}>{data[section.key]}</Text>
                         ) : section.type === 'bullets' ? (
                            data[section.key].map((point, pointIndex) => {
                                const label = pointText(point);
                                const pointDate = point && typeof point === 'object' ? (point.date || '') : '';
                                return label.trim() || pointDate ? (
                                    <View key={pointIndex} style={{ ...styles.row, marginBottom: 3 }}>
                                        <View style={{ flexDirection: 'row', flex: 1 }}>
                                            <Text style={styles.bulletText}>• {label}</Text>
                                        </View>
                                        {pointDate ? <Text>{pointDate}</Text> : null}
                                    </View>
                                ) : null;
                            })

                        ) : (
                            section.title.toLowerCase() === 'languages' ? (
                                <Text style={{ paddingLeft: 4 }}>
                                    {data[section.key]
                                        .map(lang => typeof lang === 'string' ? lang : entryLines(lang,'bulletPoints').join(' '))
                                        .join(' | ')}
                                </Text>
                            ) : (
                                data[section.key].map((item, i) => (
                                    <View key={i} style={{ marginBottom: 6 }}>
                                        <View style={styles.row}>
                                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
                                                <Text style={styles.bold}>{item.title}</Text>
                                                {item.link && (
                                                    <Text style={{ fontFamily: config.fonts.regular, marginLeft: 4 }}>
                                                        <Link src={safeUrl(item.link)} style={{ color: '#000', textDecoration: 'none' }}>[{item.linkLabel || 'Link'}]</Link>
                                                    </Text>
                                                )}
                                            </View>
                                            <Text>{item.date}</Text>
                                        </View>
                                        {entryLines(item,'bulletPoints').map((bullet, bulletIndex) => (
                                            <View key={bulletIndex} style={styles.bulletRow}>
                                                <Text style={styles.bulletText}>{bullet}</Text>
                                            </View>
                                        ))}
                                    </View>
                                ))
                            )
                        )}
                    </View>
                );

                return null;
            })}
        </Page>
    );
};

const TEMPLATE_REGISTRY = {
    'harvard-ats': HarvardTemplate,
    'jakes-resume': JakesTemplate,
    'latex-classic': LatexTemplate
};

export const ResumePDF = ({ data, templateName = 'jakes-resume', documentStyle = {} }) => {
    if (!data) return null;
    
    const TemplateComponent = TEMPLATE_REGISTRY[templateName] || JakesTemplate;
    const config = getStylesConfig(documentStyle);

    return (
        <Document>
            <TemplateComponent data={printableResume(data)} config={config} />
        </Document>
    );
};