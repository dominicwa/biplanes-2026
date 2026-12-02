// txt.h: interface for the txt class.
//
//////////////////////////////////////////////////////////////////////

#if !defined(AFX_TXT_H__15965302_44BD_4C96_9B53_F646D8A1C5AF__INCLUDED_)
#define AFX_TXT_H__15965302_44BD_4C96_9B53_F646D8A1C5AF__INCLUDED_

#if _MSC_VER > 1000
#pragma once
#endif // _MSC_VER > 1000

#include "SDL.h"

class txt  
{

public:

	txt(SDL_Surface *surface);
	virtual ~txt();

	void LoadMap(char *filename, int l_horiz, int l_vert);	
	
	void SetBufferText(char *text, int trim_place);
	void AddBufferText(char *text, int add_place);
	void InsBufferText(char *text, unsigned int position, int trim_place);
	void RemBufferText(unsigned int num_chars, int from);
	void RemBufferLine(int from);
	void WrapBufferText(unsigned int max_width, int trim_place);

	void SetDrawTransCol(int r, int g, int b);
	void SetTransparency(unsigned int amount);
	void SetDrawCropSize(int x, int y, int w, int h);

	void Draw(int x, int y);
	void Clear();

	int	 GetLetterWidth();
	int  GetLetterHeight();

protected:

private:

	void RestoreOriginal();
	void BuildBufferText(int x, int y);
	void BackupDrawSurface();
	void DrawBufferText();
	void UpdateDrawSurface();

	int  FindCharInMap(char c);

	SDL_Surface  *draw_surface;
	SDL_Surface  **letters;
	SDL_Surface  *word;
	SDL_Surface  *original;

	SDL_Rect	 position;
	SDL_Rect	 crop;

	char		 *map;
	char		 *buffer;
	unsigned int max_buffer;
	int			 num_letters;
	int			 trans_rgb[3];
	unsigned int alpha;

	bool		 buffer_set;
	bool		 trans_set;
	bool		 crop_set;
	bool		 text_built;

};

#endif // !defined(AFX_TXT_H__15965302_44BD_4C96_9B53_F646D8A1C5AF__INCLUDED_)
